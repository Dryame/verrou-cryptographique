import React, { useState } from 'react';

interface ResilientImageProps {
  sources: readonly string[];
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}

export function ResilientImage({
  sources,
  alt,
  className,
  fallback = null
}: ResilientImageProps) {
  const sourceKey = sources.join('|');
  const [prevSourceKey, setPrevSourceKey] = useState(sourceKey);
  const [srcIndex, setSrcIndex] = useState(0);

  if (prevSourceKey !== sourceKey) {
    setPrevSourceKey(sourceKey);
    setSrcIndex(0);
  }

  const currentSrc = sources[srcIndex];

  if (!currentSrc) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        setSrcIndex(prev => prev + 1);
      }}
    />
  );
}
