export type PhoneClientModule = typeof import("./phone-client");

let phoneClientPromise: Promise<PhoneClientModule> | null = null;

export const loadPhoneClient = (): Promise<PhoneClientModule> => {
  if (!phoneClientPromise) {
    phoneClientPromise = import("./phone-client");
  }
  return phoneClientPromise;
};
