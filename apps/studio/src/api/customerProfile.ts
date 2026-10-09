import type { ApiTransport } from "./transport";

export type ContactConsent = "unknown" | "opted_in" | "opted_out";

export interface ContactProfileInput {
  phone_e164: string | null;
  survey_email_consent: ContactConsent;
  survey_phone_consent: ContactConsent;
}

export interface ContactProfile extends ContactProfileInput {
  user_id: string;
  phone_verified_at: string | null;
  consent_updated_at: string;
  created_at: string;
  updated_at: string;
}

export function createCustomerProfileApi(transport: ApiTransport) {
  return {
    readContactProfile(): Promise<ContactProfile> {
      return transport.request<ContactProfile>("/customer/profile/contact", { method: "GET" });
    },
    updateContactProfile(input: ContactProfileInput): Promise<ContactProfile> {
      return transport.request<ContactProfile>("/customer/profile/contact", {
        method: "PUT",
        body: {
          phone_e164: input.phone_e164,
          survey_email_consent: input.survey_email_consent,
          survey_phone_consent: input.survey_phone_consent,
        },
      });
    },
  };
}
