import React from 'react';
import Image from 'next/image';
import { brandConfig } from '@/lib/config/brand';

export const GandeoLogo = ({ className = "" }: { className?: string }) => {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {/* Fallback to text logo if image fails or isn't perfect, but we try the image first */}
      <Image 
        src="/brand/gandeo-icon.png" 
        alt="Gandeo"
        width={32}
        height={32}
        className="h-8 w-8 object-contain rounded-md"
      />
      <span aria-hidden="true" className="hidden font-bold text-xl tracking-tight text-primary min-[440px]:inline">
        {brandConfig.name}
      </span>
    </div>
  );
};
