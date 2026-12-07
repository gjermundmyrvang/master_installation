import { useEffect, useState } from "react";

type TypeWriterProps = {
  text: string;
  characterDelay?: number;
  start?: boolean;
  onComplete?: () => void;
};

export function TypeWriter({
  text,
  characterDelay = 24,
  start = true,
  onComplete,
}: TypeWriterProps) {
  const [visibleText, setVisibleText] = useState("");

  useEffect(() => {
    if (!start) {
      return;
    }

    let characterIndex = 0;

    const intervalId = window.setInterval(() => {
      characterIndex += 1;
      setVisibleText(text.slice(0, characterIndex));

      if (characterIndex >= text.length) {
        window.clearInterval(intervalId);
        onComplete?.();
      }
    }, characterDelay);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [text, characterDelay, start, onComplete]);

  return (
    <span>
      {visibleText}
      <span className="typewriter-cursor" aria-hidden="true">
        |
      </span>
    </span>
  );
}
