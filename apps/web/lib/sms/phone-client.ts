import {
  AsYouType,
  type CountryCode,
  type MetadataJson,
  parseIncompletePhoneNumber,
  parsePhoneNumberFromString,
} from "libphonenumber-js/core";
import metadata from "libphonenumber-js/metadata.min.json";

import { DEFAULT_PHONE_COUNTRY, getDefaultPhoneCountry } from "./country-phone-data";

const phoneMetadata: MetadataJson = metadata;

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string | null;
  error?: string;
  detectedCountry?: CountryCode;
  possibleCountries?: CountryCode[];
}

export interface ParsedPhoneInput {
  country: CountryCode;
  displayValue: string;
  nationalNumber: string;
  normalized: string | null;
}

function parsePhoneNumberValue(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
) {
  const trimmedPhone = phone.trim();
  if (!trimmedPhone) return undefined;

  const defaultCountry = getDefaultPhoneCountry(defaultCountryCode);

  return parsePhoneNumberFromString(trimmedPhone, defaultCountry, phoneMetadata);
}

export function normalizePhoneNumber(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): string | null {
  const phoneNumber = parsePhoneNumberValue(phone, defaultCountryCode);

  if (!phoneNumber?.isPossible()) {
    return null;
  }

  return phoneNumber.number;
}

export function parsePhoneInput(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): ParsedPhoneInput {
  const defaultCountry = getDefaultPhoneCountry(defaultCountryCode);
  const formatter = new AsYouType(defaultCountry, phoneMetadata);
  const displayValue = formatter.input(phone);
  const phoneNumber = parsePhoneNumberValue(phone, defaultCountry);

  if (phoneNumber) {
    return {
      country: phoneNumber.country ?? formatter.getCountry() ?? defaultCountry,
      displayValue: phoneNumber.isPossible() ? phoneNumber.formatInternational() : displayValue,
      nationalNumber: phoneNumber.nationalNumber,
      normalized: phoneNumber.isPossible() ? phoneNumber.number : null,
    };
  }

  return {
    country: formatter.getCountry() ?? defaultCountry,
    displayValue,
    nationalNumber: formatter.getNumber()?.nationalNumber ?? parseIncompletePhoneNumber(phone),
    normalized: null,
  };
}

export function formatPhoneInput(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): string {
  const formatter = new AsYouType(getDefaultPhoneCountry(defaultCountryCode), phoneMetadata);

  return formatter.input(phone);
}

export function getPhoneInputCountry(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): CountryCode {
  return parsePhoneInput(phone, defaultCountryCode).country;
}

export function getPhoneNationalNumber(phone: string): string {
  return parseIncompletePhoneNumber(phone);
}

export function validateAndNormalizePhone(
  phone: string,
  defaultCountryCode: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): PhoneValidationResult {
  if (!phone || typeof phone !== "string") {
    return {
      valid: false,
      normalized: null,
      error: "Phone number is required",
    };
  }

  const phoneNumber = parsePhoneNumberValue(phone, defaultCountryCode);

  if (!phoneNumber) {
    return {
      valid: false,
      normalized: null,
      error: "Invalid phone number format",
    };
  }

  if (!phoneNumber.isPossible()) {
    return {
      valid: false,
      normalized: null,
      error: "Invalid phone number length",
      detectedCountry: phoneNumber.country,
      possibleCountries: phoneNumber.getPossibleCountries(),
    };
  }

  return {
    valid: true,
    normalized: phoneNumber.number,
    detectedCountry: phoneNumber.country,
    possibleCountries: phoneNumber.getPossibleCountries(),
  };
}

export function isValidPhoneFormat(phone: string): boolean {
  return validateAndNormalizePhone(phone).valid;
}

export function formatPhoneForDisplay(phone: string): string {
  const phoneNumber = parsePhoneNumberValue(phone);

  if (!phoneNumber?.isPossible()) {
    return phone;
  }

  return phoneNumber.formatInternational();
}
