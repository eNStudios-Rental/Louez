export {
  getCountriesSortedForDisplay,
  getCountryPhoneData,
  getDefaultPhoneCountry,
  getSupportedPhoneCountry,
  type CountryPhoneData,
  type CountryPhoneOption,
  type PhoneCountryCode,
} from "./country-phone-data";

export {
  formatPhoneForDisplay,
  formatPhoneInput,
  getPhoneInputCountry,
  getPhoneNationalNumber,
  isValidPhoneFormat,
  normalizePhoneNumber,
  parsePhoneInput,
  validateAndNormalizePhone,
  type ParsedPhoneInput,
  type PhoneValidationResult,
} from "./phone-client";
