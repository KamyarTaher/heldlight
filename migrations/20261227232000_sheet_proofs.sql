-- Known editions bound the work of a public proof. Draft dimensions are private.
create table public.paper_editions (
  edition text primary key check (length(edition) between 1 and 32),
  cols integer not null check (cols between 3 and 96),
  rows integer not null check (rows between 3 and 64),
  pitch_mm integer not null check (pitch_mm between 1 and 5),
  published boolean not null default false
);

insert into public.paper_editions (edition, cols, rows, pitch_mm, published)
values ('postcard-v1', 84, 54, 2, true);

alter table public.paper_editions enable row level security;
revoke all on public.paper_editions from public, anon, authenticated;
grant select on public.paper_editions to anon, authenticated;
create policy read_released_editions on public.paper_editions
  for select to anon, authenticated using (published);

-- An independent reachability test, not a second optimizer. No design is stored.
-- A '1' in source_bits or held_bits denotes an opening. A '1' in lit_bits
-- requires that opening to remain. Index 0 is the upper-left corner.
-- Malformed input is an error. A card that breaks a rule gets a verdict that says why.
create function public.prove_sheet(
  edition_id text, source_bits text, held_bits text, lit_bits text
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  spec public.paper_editions%rowtype;
  n integer;
  source_mask bit varying;
  held_mask bit varying;
  lights bit varying;
  paper integer;
  attached integer;
begin
  select * into spec from public.paper_editions where edition = edition_id and published;
  if not found then
    raise exception 'Unknown edition' using errcode = '22023';
  end if;
  n := spec.cols * spec.rows;
  if octet_length(source_bits) is distinct from n or
     octet_length(held_bits) is distinct from n or
     octet_length(lit_bits) is distinct from n then
    raise exception 'Invalid masks' using errcode = '22023';
  end if;
  if (source_bits || held_bits || lit_bits) ~ '[^01]' then
    raise exception 'Invalid masks' using errcode = '22023';
  end if;
  source_mask := source_bits::bit varying;
  held_mask := held_bits::bit varying;
  lights := lit_bits::bit varying;
  if (held_mask & source_mask) <> held_mask or (held_mask & lights) <> lights then
    return jsonb_build_object('connected', false, 'refused', 'Changed paper or protected light');
  end if;
  if exists (
    select from generate_series(0, n - 1) as g(i)
    where (i < spec.cols or i >= n - spec.cols or i % spec.cols in (0, spec.cols - 1))
      and get_bit(source_mask, i) = 1
  ) then
    return jsonb_build_object('connected', false, 'refused', 'Broken border');
  end if;

  -- UNION deduplicates visited cells. Horizontal moves stop at row boundaries.
  with recursive reached(i) as (
    select 0
    union
    select p.j from reached r
    cross join lateral (values
      (case when r.i >= spec.cols then r.i - spec.cols end),
      (case when r.i < n - spec.cols then r.i + spec.cols end),
      (case when r.i % spec.cols > 0 then r.i - 1 end),
      (case when r.i % spec.cols < spec.cols - 1 then r.i + 1 end)
    ) as p(j)
    where p.j is not null and get_bit(held_mask, p.j) = 0
  ) select count(*) into attached from reached;
  paper := n - bit_count(held_mask);
  return jsonb_build_object(
    'connected', paper = attached,
    'loose', paper - attached,
    'paper', paper,
    'restored', bit_count(source_mask) - bit_count(held_mask),
    'widthMm', spec.cols * spec.pitch_mm,
    'heightMm', spec.rows * spec.pitch_mm
  );
end
$$;
revoke all on function public.prove_sheet(text, text, text, text) from public;
grant execute on function public.prove_sheet(text, text, text, text) to anon, authenticated;
