import { RNHostView } from "@expo/ui";

import { Pictures } from "@/components/media/pictures";
import { Album } from "@/components/media/thumb";
import { pictureOf } from "@/hooks/use-media";
import type { Shared, Shown } from "@/live/media";
import { metrics } from "@/ui/tokens";

const isPicture = (one: Shown): one is Shared & { shape: number } =>
  "id" in one && one.shape !== undefined;

export const Media = ({
  media,
  size,
  side = "end",
  dim = false,
}: {
  media: Shown[];
  size: "turn" | "line";
  side?: "start" | "end";
  dim?: boolean;
}) => {
  const pictures = media.filter(isPicture);
  const rest = media.filter((one) => !isPicture(one));

  return (
    <>
      <Pictures
        pictures={pictures.map((picture, i) => ({
          ...pictureOf(picture.id),
          shape: picture.shape,
          label: pictures.length === 1 ? "Picture" : `Picture ${i + 1}`,
        }))}
        height={metrics.picture[size]}
      />
      {rest.length ? (
        <RNHostView matchContents>
          <Album media={rest} width={metrics.media[size]} side={side} dim={dim} />
        </RNHostView>
      ) : null}
    </>
  );
};
