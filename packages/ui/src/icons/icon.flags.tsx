import type { HTMLAttributes } from "react";

import { cn } from "../lib/utils";

const KNOWN_FLAG_KEYS = new Set(
  "AC AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BQ-SA BQ-SE BQ_BO BQ_SA BQ_SE BR BS BT BV BW BY BZ CA CA-BC CC CD CF CG CH CI CK CL CL-EI CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EA-ML EC EC-W EE EG EH ER ES ES-BV ES-CE ES-IB ES_CT ET EU FI FJ FK FL-BR FM FO FR FR-COR GA GB GB-ORK GB-SCT GB-WLS GB_ENG GB_NIR GB_SCT GB_WLS GD GE GE-AB GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU IC ID IE IL IM IN IO IQ IR IS IT IT-82 IT-88 JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD MD-SN ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PT-20 PT-30 PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TA TB TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM UN US US-HI US-MP UY UZ VA VC VE VG VI VN VU WF WS XA XC XK XO XS YE YT ZA ZM ZW".split(
    " ",
  ),
);

interface CountryFlagProps extends HTMLAttributes<HTMLSpanElement> {
  country: string;
  countryName?: string;
}

const CountryFlag = ({ country, countryName = country, className, ...props }: CountryFlagProps) => {
  const key = country.toUpperCase();

  if (!KNOWN_FLAG_KEYS.has(key)) return null;

  return (
    <span
      className={cn(className, "rounded overflow-hidden")}
      role="img"
      aria-label={countryName}
      {...props}
    >
      <img
        src={`/flags/${key}.svg`}
        alt=""
        title={countryName}
        aria-hidden="true"
        width={30}
        height={20}
      />
    </span>
  );
};

export { CountryFlag };
export type { CountryFlagProps };
