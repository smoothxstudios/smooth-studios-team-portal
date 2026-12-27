"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { useAccount } from "@/components/accounts";
import { type Reference } from "@/lib/shot-list";

type ReferenceImageProps = { image: Reference; className?: string };

export function ReferenceImage({ image, className = "" }: ReferenceImageProps) {
  const { user } = useAccount();
  const account = encodeURIComponent(user?.id || "__signed_out__");
  const src = `/api/images/${image.id}?account=${account}${className === "expanded-image" ? "" : "&preview=1"}`;
  // A different account or image starts with a fresh retry budget.
  return <ReferencePreview key={src} src={src} image={image} className={className} />;
}

function ReferencePreview({ src, image, className }: ReferenceImageProps & { src: string }) {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    if (failed && !retry) {
      const timer = setTimeout(() => {
        setRetry(true);
        setFailed(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [failed, retry]);
  return failed ? (
    <span className={"image-failed " + className}>
      <ImageIcon size={22} />
      Image unavailable
    </span>
  ) : (
    <img
      src={retry ? src + "&retry=1" : src}
      alt={image.caption || image.name}
      className={className}
      loading={className === "expanded-image" ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
