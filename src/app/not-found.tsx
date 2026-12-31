import Link from "next/link";
import { AppFrame } from "@/components/app-frame";

export default function NotFound() {
  return (
    <AppFrame title="No app here" summary="This address doesn't match an app in OpenDIU.">
      <Link href="/" className="btn">Go home</Link>
    </AppFrame>
  );
}
