"use client";

import * as React from "react";
import { CertificateRequestForm } from "@/components/services/certificate-request-form";

export function BaptismalForm(): React.ReactElement {
  return (
    <CertificateRequestForm
      serviceType="baptismal_cert"
      displayName="Baptismal Certificate"
    />
  );
}
