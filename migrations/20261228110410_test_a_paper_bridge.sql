-- Count what detaches if the cutter removes one restored cell. The original
-- proof stays available to old clients. Neither function writes a design.
create function public.test_bridge(
  edition_id text, source_bits text, held_bits text, lit_bits text, cell_index integer
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  intact jsonb;
  torn text;
begin
  intact := public.prove_sheet(edition_id, source_bits, held_bits, lit_bits);
  if (intact->>'connected')::boolean is not true then
    return jsonb_build_object('refused', 'Expected a connected card');
  end if;
  if cell_index is null or cell_index < 0 or cell_index >= length(source_bits) then
    raise exception 'Invalid bridge index' using errcode = '22023';
  end if;
  if substr(source_bits, cell_index + 1, 1) <> '1' or
     substr(held_bits, cell_index + 1, 1) <> '0' then
    return jsonb_build_object('refused', 'Choose a restored square');
  end if;
  torn := overlay(held_bits placing '1' from cell_index + 1 for 1);
  return public.prove_sheet(edition_id, source_bits, torn, lit_bits) ||
         jsonb_build_object('cell', cell_index);
end
$$;
revoke all on function public.test_bridge(text, text, text, text, integer) from public;
grant execute on function public.test_bridge(text, text, text, text, integer) to anon, authenticated;
