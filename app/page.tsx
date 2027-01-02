import FrontDoor, { frontDoor } from "@/components/about/FrontDoor";

// What locus is, for whoever isn't signed in. (Signed in, this address shows Discover: lib/supabase/proxy.ts.)
export const metadata = frontDoor({ absolute: "locus: a place to publish your ideas" });

export default function Home() {
  return <FrontDoor />;
}
