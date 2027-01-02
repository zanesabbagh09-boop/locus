import FrontDoor, { frontDoor } from "@/components/about/FrontDoor";

// The same page as "/" signed out, for everyone, signed in or not.
export const metadata = frontDoor("about");

export default function AboutPage() {
  return <FrontDoor />;
}
