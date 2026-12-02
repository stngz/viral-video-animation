"use client";

import React from "react";
import { AuthGate } from "@/components/AuthGate";
import { StudioApp } from "@/components/StudioApp";

export default function HomePage() {
  return (
    <AuthGate>
      {({ userEmail, userName, isGoogleAuth, onSignOut }) => (
        <StudioApp
          userEmail={userEmail}
          userName={userName}
          isGoogleAuth={isGoogleAuth}
          onSignOut={onSignOut}
        />
      )}
    </AuthGate>
  );
}
