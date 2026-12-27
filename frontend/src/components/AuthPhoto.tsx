import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { apiFetchBlobUrl } from "../lib/apiClient";

interface AuthPhotoProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export function AuthPhoto({ src, alt, className = "", onClick }: AuthPhotoProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    setBlobUrl(null);

    apiFetchBlobUrl(src)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) {
          objectUrl = url;
          setBlobUrl(url);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[var(--bg-subtle)] text-[var(--text-muted)] ${className}`}
      >
        <ImageOff className="h-5 w-5 opacity-60" />
      </div>
    );
  }

  if (!blobUrl) {
    return <div className={`animate-pulse bg-[var(--bg-subtle)] ${className}`} />;
  }

  return (
    <img
      src={blobUrl}
      alt={alt}
      onClick={onClick}
      className={className}
      loading="lazy"
    />
  );
}
