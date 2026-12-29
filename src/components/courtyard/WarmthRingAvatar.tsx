"use client";

import React from "react";

interface WarmthRingAvatarProps {
  name: string;
  driftScore: number;
  missingYou?: boolean;
  size?: number;
}

export function WarmthRingAvatar({
  name,
  driftScore,
  missingYou = false,
  size = 56,
}: WarmthRingAvatarProps) {
  const initial = (name.trim()[0] || "A").toUpperCase();
  const isUrgent = missingYou || driftScore >= 0.72;
  const isDrifting = !isUrgent && driftScore >= 0.4;

  const ringColor = isUrgent
    ? "#B84326"
    : isDrifting
      ? "#C98617"
      : "#2B6249";
  const bgTint = isUrgent
    ? "#FBECE7"
    : isDrifting
      ? "#FDF4DF"
      : "#EBF3EE";

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size + 12, height: size + 12 }}
      aria-label={`${name} warmth status`}
    >
      <svg
        viewBox="0 0 72 72"
        className={`absolute inset-0 h-full w-full ${isUrgent ? "animate-heartbeat" : ""}`}
        aria-hidden="true"
      >
        {isUrgent && (
          <circle
            cx="36"
            cy="36"
            r="34"
            fill="none"
            stroke="#B84326"
            strokeOpacity="0.28"
            strokeWidth="2"
          />
        )}
        <circle
          cx="36"
          cy="36"
          r="30"
          fill="none"
          stroke={ringColor}
          strokeWidth={isUrgent ? "2.6" : "2.2"}
          strokeDasharray={isDrifting ? "5 4" : undefined}
        />
      </svg>
      <div
        className="font-editorial relative flex items-center justify-center rounded-full text-xl font-semibold text-[#1A2238]"
        style={{
          width: size - 4,
          height: size - 4,
          backgroundColor: bgTint,
          border: `1px solid ${ringColor}40`,
        }}
      >
        {initial}
      </div>
    </div>
  );
}
