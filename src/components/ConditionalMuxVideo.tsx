// src/components/ConditionalMuxVideo.tsx
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useStore } from "@nanostores/react";
import {
  $cookiePreferences,
  $hasConsented,
  $showBanner,
  initCookieStore,
  openCookieSettings,
} from "@/stores/cookies";
import MuxVideoEmbed, { type MuxVideoEmbedProps } from "./MuxVideoEmbed";

interface ConditionalMuxVideoProps extends Partial<MuxVideoEmbedProps> {
  children?: ReactNode;
  fallback?: ReactNode;
}

const noticeBoxStyle: CSSProperties = {
  padding: "2rem 1.5rem",
  backgroundColor: "#f8f8ff",
  border: "2px solid #18222f",
  boxShadow: "4px 4px 0 #18222f",
  textAlign: "center",
  color: "#18222f",
  fontFamily: "var(--font-fira)",
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
};

const settingsButtonStyle: CSSProperties = {
  marginTop: "0.85rem",
  padding: "0.65rem 1.25rem",
  backgroundColor: "#18222f",
  color: "#fc6c14",
  border: "2px solid #18222f",
  boxShadow: "3px 3px 0 #fc6c14",
  fontFamily: "var(--font-fira)",
  fontSize: "0.88rem",
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  cursor: "pointer",
};

export function ConditionalMuxVideo({
  children,
  fallback,
  playbackId,
  thumbnailTime,
  autoPlay,
  muted,
  title,
  poster,
  fill,
  className,
}: ConditionalMuxVideoProps) {
  const [hydrated, setHydrated] = useState(false);
  const preferences = useStore($cookiePreferences);
  const hasConsented = useStore($hasConsented);
  const showBanner = useStore($showBanner);

  useEffect(() => {
    initCookieStore();
    setHydrated(true);
  }, []);

  if (!hydrated || (!hasConsented && !showBanner)) {
    return (
      <div style={{ ...noticeBoxStyle, minHeight: "220px" }} aria-busy="true" />
    );
  }

  if (!hasConsented) {
    return (
      fallback || (
        <div style={noticeBoxStyle}>
          <p style={{ margin: 0 }}>
            Video wird geladen, nachdem Sie den Cookie-Einstellungen zugestimmt
            haben.
          </p>
        </div>
      )
    );
  }

  if (preferences.functional) {
    if (playbackId) {
      return (
        <MuxVideoEmbed
          playbackId={playbackId}
          thumbnailTime={thumbnailTime}
          autoPlay={autoPlay}
          muted={muted}
          title={title}
          poster={poster}
          fill={fill}
          className={className}
        />
      );
    }
    return <>{children}</>;
  }

  return (
    fallback || (
      <div style={noticeBoxStyle}>
        <p style={{ margin: 0 }}>
          Für die Videowiedergabe müssen funktionale Cookies aktiviert werden.
        </p>
        <button
          type="button"
          onClick={openCookieSettings}
          style={settingsButtonStyle}
        >
          Cookie-Einstellungen ändern
        </button>
      </div>
    )
  );
}

export default ConditionalMuxVideo;
