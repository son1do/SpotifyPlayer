import { useEffect, useRef, useState } from 'react';

interface MarqueeTextProps {
  text: string;
  className?: string;
}

export function MarqueeText({ text, className = '' }: MarqueeTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const inner = textRef.current;
      if (!container || !inner) return;
      const diff = Math.ceil(inner.scrollWidth - container.clientWidth);
      setOverflowPx(diff > 4 ? diff : 0);
    };

    measure();
    const observer = new ResizeObserver(measure);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [text]);

  const durationSec = Math.max(6, Math.min(18, overflowPx / 22 + 4));

  return (
    <div
      ref={containerRef}
      className={`marquee-container ${overflowPx > 0 ? 'is-overflowing' : ''} ${className}`}
      title={text}
    >
      <span
        ref={textRef}
        className="marquee-content"
        style={
          overflowPx > 0
            ? ({
                '--marquee-offset': `-${overflowPx}px`,
                '--marquee-duration': `${durationSec}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </div>
  );
}
