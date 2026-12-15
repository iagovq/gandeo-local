'use client';

import React from 'react';
import Image from 'next/image';
import styles from './GandinoIcon.module.css';

export type GandinoIconProps = {
  size?: number;
  className?: string;
  variant?: 'auto' | 'on-primary' | 'light' | 'dark';
  style?: React.CSSProperties;
  alt?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
};

export function GandinoIcon({
  size = 32,
  className = '',
  variant = 'auto',
  style = {},
  alt = '',
  'aria-hidden': ariaHidden = true,
}: GandinoIconProps) {
  const variantClass =
    variant === 'on-primary'
      ? styles.onPrimary
      : variant === 'light'
      ? styles.forceLight
      : variant === 'dark'
      ? styles.forceDark
      : '';

  const wrapperClasses = `${styles.wrapper} ${variantClass} ${className}`.trim();

  return (
    <span
      className={wrapperClasses}
      style={{
        width: size,
        height: size,
        ...style,
      }}
      aria-hidden={ariaHidden}
    >
      <Image
        src="/brand/gandino/gandino-icon-light-v2.png"
        alt={alt}
        width={size}
        height={size}
        className={styles.lightImg}
        priority={false}
      />
      <Image
        src="/brand/gandino/gandino-icon-dark-v2.png"
        alt={alt}
        width={size}
        height={size}
        className={styles.darkImg}
        priority={false}
      />
    </span>
  );
}
