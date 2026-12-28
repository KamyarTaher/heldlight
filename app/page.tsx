import { publicBackend } from "../lib/proof";
import { Studio } from "./studio";

export default function Page() {
  const backend = publicBackend(
    process.env.AMPLIFY_BACKEND_URL,
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
  return <Studio backend={backend} />;
}
