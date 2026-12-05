import { readArt } from "@/lib/art";
import Registration from "./registration";

// Server component: picks up public/art/* at build time, the rest of the page is client-side.
export default function Page() {
  return <Registration art={readArt()} />;
}
