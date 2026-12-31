import { Home } from "@/components/home";
import { CampusArt } from "@/components/campus-art";
import { Wallpaper } from "@/components/wallpaper";

export default function Page() {
  return (
    <>
      <Wallpaper campus={<CampusArt className="size-full overflow-visible" />} />
      <Home />
    </>
  );
}
