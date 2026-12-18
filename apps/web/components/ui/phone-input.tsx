"use client";

import * as React from "react";

import { GlobeIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@louez/ui/components/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxTrigger,
} from "@louez/ui/components/combobox";
import { Input } from "@louez/ui/components/input";
import { CountryFlag } from "@louez/ui/icons/flags";
import { cn } from "@louez/utils";

import {
  type CountryPhoneOption,
  getCountriesSortedForDisplay,
  getCountryPhoneData,
  getDefaultPhoneCountry,
} from "@/lib/sms/country-phone-data";
import { loadPhoneClient, type PhoneClientModule } from "@/lib/sms/load-phone-client";

const getPhoneCountryPrefix = (country: string) => `+${getCountryPhoneData(country).code}`;

type PendingPhoneEdit =
  | { kind: "input"; value: string; fallbackCountry: string }
  | {
      kind: "country";
      option: CountryPhoneOption;
      inputValue: string;
      selectedCountry: string | null;
    };

export interface PhoneInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value"
> {
  value?: string;
  onChange?: (value: string) => void;
  defaultCountry?: string;
}

/**
 * PhoneInput component with country selector
 *
 * Features:
 * - Searchable country combobox for all libphonenumber-js supported countries
 * - Auto-formats national and international numbers
 * - Outputs E.164 format (+33612345678)
 * - Handles various input formats (0612..., +33612..., 0033612...)
 */
const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ className, value = "", onChange, defaultCountry = "PL", disabled, ...props }, ref) => {
    const t = useTranslations("common.phoneInput");
    const countries = React.useMemo(() => getCountriesSortedForDisplay(), []);
    const [selectedCountry, setSelectedCountry] = React.useState<string | null>(() =>
      getDefaultPhoneCountry(defaultCountry),
    );
    const [inputValue, setInputValue] = React.useState(
      () => value.trim() || getPhoneCountryPrefix(getDefaultPhoneCountry(defaultCountry)),
    );

    const phoneClientRef = React.useRef<PhoneClientModule | null>(null);
    const pendingEditRef = React.useRef<PendingPhoneEdit | null>(null);
    const onChangeRef = React.useRef(onChange);
    const valueRef = React.useRef(value);
    const defaultCountryRef = React.useRef(defaultCountry);

    React.useEffect(() => {
      onChangeRef.current = onChange;
      valueRef.current = value;
      defaultCountryRef.current = defaultCountry;
    }, [defaultCountry, onChange, value]);

    const emitChange = React.useCallback(
      (client: PhoneClientModule | null, country: string, national: string) => {
        const rawPhone = national.trim();
        if (!rawPhone || rawPhone === getPhoneCountryPrefix(country)) {
          onChangeRef.current?.("");
          return;
        }

        if (!client) return;
        onChangeRef.current?.(client.normalizePhoneNumber(rawPhone, country) ?? rawPhone);
      },
      [],
    );

    const syncFromValue = React.useCallback(
      (client: PhoneClientModule, nextValue: string, nextDefaultCountry: string) => {
        const parsed = client.parsePhoneInput(nextValue, nextDefaultCountry);
        if (nextValue.trim()) {
          setSelectedCountry(parsed.country);
        } else {
          setSelectedCountry(getDefaultPhoneCountry(nextDefaultCountry));
        }
        setInputValue(parsed.displayValue || getPhoneCountryPrefix(parsed.country));
      },
      [],
    );

    const applyCountryChange = React.useCallback(
      (
        client: PhoneClientModule,
        option: CountryPhoneOption,
        currentInput: string,
        currentCountry: string | null,
      ) => {
        const country = getDefaultPhoneCountry(option.iso);
        const parsedInput = client.parsePhoneInput(currentInput, currentCountry);
        const nationalNumber = parsedInput.nationalNumber.startsWith("+")
          ? ""
          : parsedInput.nationalNumber;
        const nextInputValue = nationalNumber
          ? client.formatPhoneInput(`+${option.code}${nationalNumber}`, country)
          : getPhoneCountryPrefix(country);

        setSelectedCountry(country);
        setInputValue(nextInputValue);
        emitChange(client, country, nextInputValue);
      },
      [emitChange],
    );

    const applyNumberChange = React.useCallback(
      (client: PhoneClientModule, input: string, fallbackCountry: string) => {
        const formatted = client.formatPhoneInput(input, fallbackCountry);
        const nextCountry = input.trim()
          ? client.getPhoneInputCountry(input, fallbackCountry)
          : getDefaultPhoneCountry(fallbackCountry);
        const nextInputValue = formatted || getPhoneCountryPrefix(nextCountry);

        setSelectedCountry(nextCountry);
        setInputValue(nextInputValue);
        emitChange(client, nextCountry, nextInputValue);
      },
      [emitChange],
    );

    React.useEffect(() => {
      let cancelled = false;

      void loadPhoneClient()
        .then((client) => {
          if (cancelled) return;
          phoneClientRef.current = client;

          const pendingEdit = pendingEditRef.current;
          pendingEditRef.current = null;
          if (pendingEdit) {
            if (pendingEdit.kind === "input") {
              applyNumberChange(client, pendingEdit.value, pendingEdit.fallbackCountry);
            } else {
              applyCountryChange(
                client,
                pendingEdit.option,
                pendingEdit.inputValue,
                pendingEdit.selectedCountry,
              );
            }
            return;
          }

          syncFromValue(client, valueRef.current, defaultCountryRef.current);
        })
        .catch(() => {
          // Keep the lightweight country selector and prefix usable if the parser chunk fails.
        });

      return () => {
        cancelled = true;
      };
    }, [applyCountryChange, applyNumberChange, syncFromValue]);

    // Update internal state when value or defaultCountry changes externally.
    // While no number is typed, keep the default country selected so the field
    // stays aligned with the country and currency defaults from the form.
    React.useEffect(() => {
      const client = phoneClientRef.current;
      if (!client) return;

      syncFromValue(client, value, defaultCountry);
    }, [defaultCountry, syncFromValue, value]);

    const selectedOption = React.useMemo(
      () => countries.find((country) => country.iso === selectedCountry) ?? null,
      [countries, selectedCountry],
    );

    const handleCountryChange = (option: CountryPhoneOption | null) => {
      if (option === null) return;

      const client = phoneClientRef.current;
      if (!client) {
        pendingEditRef.current = {
          kind: "country",
          option,
          inputValue,
          selectedCountry,
        };
        setSelectedCountry(getDefaultPhoneCountry(option.iso));
        return;
      }

      applyCountryChange(client, option, inputValue, selectedCountry ?? defaultCountry);
    };

    const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.target.value;
      const fallbackCountry = selectedCountry ?? defaultCountry;
      const client = phoneClientRef.current;
      if (!client) {
        pendingEditRef.current = { kind: "input", value: input, fallbackCountry };
        setInputValue(input);
        return;
      }

      applyNumberChange(client, input, fallbackCountry);
    };

    return (
      <div className={cn("flex gap-0 ", className)}>
        <Combobox
          items={countries}
          value={selectedOption}
          onValueChange={handleCountryChange}
          itemToStringLabel={(item) => (item ? `${item.name} +${item.code}` : "")}
          isItemEqualToValue={(a, b) => a?.iso === b?.iso}
          disabled={disabled}
        >
          <ComboboxTrigger
            aria-label={selectedOption?.name ?? t("selectCountry")}
            render={
              <Button
                variant="outline"
                className="w-12 shrink-0 relative focus-visible:z-10 justify-center px-0 font-normal rounded-r-none "
              />
            }
          >
            {selectedOption ? (
              <CountryFlag
                country={selectedOption.iso}
                countryName={selectedOption.name}
                className="h-4 w-6 shrink-0 [&_img]:size-full [&_svg]:size-full"
              />
            ) : (
              <GlobeIcon className="text-muted-foreground" />
            )}
          </ComboboxTrigger>
          <ComboboxPopup className="">
            <div className="border-b p-1.5">
              <ComboboxInput showTrigger={false} size="sm" placeholder={t("searchCountry")} />
            </div>
            <ComboboxEmpty>{t("noResults")}</ComboboxEmpty>
            <ComboboxList>
              {(country: CountryPhoneOption) => (
                <ComboboxItem key={country.iso} value={country}>
                  <span className="flex items-center gap-2">
                    <CountryFlag
                      country={country.iso}
                      countryName={country.name}
                      className="h-4 w-6 shrink-0 [&_img]:size-full [&_svg]:size-full"
                    />
                    <span className="truncate">{country.name}</span>
                    <span className="text-muted-foreground ml-auto">+{country.code}</span>
                  </span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxPopup>
        </Combobox>
        <Input
          ref={ref}
          type="tel"
          inputMode="tel"
          value={inputValue}
          onChange={handleNumberChange}
          disabled={disabled}
          className="flex-1 rounded-l-none before:rounded-l-none -ml-px focus-visible:z-10"
          {...props}
        />
      </div>
    );
  },
);
PhoneInput.displayName = "PhoneInput";

export { PhoneInput };
