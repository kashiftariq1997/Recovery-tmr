import {
  reactExtension,
  Banner,
  BlockStack,
  useApi,
  useTranslate,
  TextBlock,
  DateField,
  View,
  Select,
  useCustomer,
  useApplyShippingAddressChange,
  useShippingAddress,
  DisabledDate,
  InlineLayout,
  Text,
  Divider,
} from "@shopify/ui-extensions-react/checkout";
import { admins, createDateObject, generateUniqueString } from "./Config";
import { useState, useEffect } from "react";

export default reactExtension("purchase.checkout.shipping-option-list.render-before", () => (
  <Extension />
));

const generateTimeOptions = (is24Hour = true) => {
  const options = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 15) {
      let timeLabel;
      let timeValue = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

      if (is24Hour) {
        timeLabel = timeValue;
      } else {
        // 12-hour format for US/CA
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        const ampm = hour >= 12 ? 'PM' : 'AM';
        timeLabel = `${displayHour}:${String(minute).padStart(2, '0')} ${ampm}`;
      }

      options.push({ value: timeValue, label: timeLabel });
    }
  }
  return options;
};

const getTimezoneInfo = (isoCode) => {
  const isNorthAmerica = ["CA", "US"].includes(isoCode);
  return {
    timezone: isNorthAmerica ? "America/Los_Angeles" : "Europe/Budapest",
    region: isNorthAmerica ? "North America" : "Europe",
    currency: isNorthAmerica ? "USD" : "EUR",
    dateFormat: isNorthAmerica ? "MM/DD/YYYY" : "DD/MM/YYYY",
    use24Hour: !isNorthAmerica,
    flagEmoji: isNorthAmerica ? "🇺🇸" : "🇪🇺",
    timeZoneLabel: isNorthAmerica ? "Pacific Time" : "Central European Time"
  };
};

const isDST = (date, timezone) => {
  // Helper function to determine if a date is in Daylight Saving Time
  const year = date.getFullYear();

  if (timezone === "America/Los_Angeles") {
    // Pacific Time DST rules: Second Sunday in March to First Sunday in November
    const marchSecondSunday = new Date(year, 2, 8); // March 8th as starting point
    marchSecondSunday.setDate(8 + (7 - marchSecondSunday.getDay()) % 7); // Find second Sunday

    const novemberFirstSunday = new Date(year, 10, 1); // November 1st as starting point
    novemberFirstSunday.setDate(1 + (7 - novemberFirstSunday.getDay()) % 7); // Find first Sunday

    return date >= marchSecondSunday && date < novemberFirstSunday;

  } else if (timezone === "Europe/Budapest") {
    // Central European Time DST rules: Last Sunday in March to Last Sunday in October
    const marchLastSunday = new Date(year, 2, 31); // March 31st as starting point
    marchLastSunday.setDate(31 - (marchLastSunday.getDay() || 7) + 1); // Find last Sunday

    const octoberLastSunday = new Date(year, 9, 31); // October 31st as starting point
    octoberLastSunday.setDate(31 - (octoberLastSunday.getDay() || 7) + 1); // Find last Sunday

    return date >= marchLastSunday && date < octoberLastSunday;
  }

  return false;
};

const createTimezoneAwareDate = (selectedDate, selectedTime, isoCode) => {
  if (!selectedDate || !selectedTime) return null;

  const timezoneInfo = getTimezoneInfo(isoCode);

  // Parse the selected date and time
  const [year, month, day] = selectedDate.split('-').map(Number);
  const [hours, minutes] = selectedTime.split(':').map(Number);

  if (timezoneInfo.timezone === "America/Los_Angeles") {
    // For Los Angeles (Pacific Time)

    // Create a Date object that represents the time as if it were in UTC
    // This avoids browser timezone interpretation issues
    const pacificDateTime = new Date(Date.UTC(year, month - 1, day, hours, minutes));

    // Check if this date would be in DST in Pacific timezone
    const isDSTActive = isDST(pacificDateTime, "America/Los_Angeles");

    // Now convert from Pacific time to actual UTC
    // PST is UTC-8, so Pacific time + 8 hours = UTC
    // PDT is UTC-7, so Pacific time + 7 hours = UTC
    const offsetHours = isDSTActive ? 7 : 8; // Hours to ADD to get UTC
    const utcDate = new Date(pacificDateTime.getTime() + (offsetHours * 60 * 60 * 1000));

    // For display, format directly from the selected values (what the user actually picked)
    const displayDate = `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
    const displayHour = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayTime = `${displayHour}:${String(minutes).padStart(2, '0')} ${ampm}`;

    return {
      localDate: pacificDateTime,
      utcDate: utcDate,
      isoString: utcDate.toISOString(),
      displayDate,
      displayTime,
      originalSelection: `${selectedDate} ${selectedTime}`,
      timezoneOffset: isDSTActive ? -7 : -8, // Pacific is UTC-7 (PDT) or UTC-8 (PST)
      isDST: isDSTActive,
      timezoneAbbrev: isDSTActive ? "PDT" : "PST",
      ...timezoneInfo
    };

  } else {
    // For Budapest (Central European Time)

    // Create a Date object that represents the time as if it were in UTC
    const europeanDateTime = new Date(Date.UTC(year, month - 1, day, hours, minutes));

    // Check if this date would be in DST in European timezone
    const isDSTActive = isDST(europeanDateTime, "Europe/Budapest");

    // Convert CET/CEST to UTC
    // CET is UTC+1, so to convert TO UTC we SUBTRACT 1 hour
    // CEST is UTC+2, so to convert TO UTC we SUBTRACT 2 hours
    const offsetHours = isDSTActive ? 2 : 1; // Hours to SUBTRACT to get UTC
    const utcDate = new Date(europeanDateTime.getTime() - (offsetHours * 60 * 60 * 1000));

    // For display, format directly from the selected values (what the user actually picked)
    const displayDate = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    const displayTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

    return {
      localDate: europeanDateTime,
      utcDate: utcDate,
      isoString: utcDate.toISOString(),
      displayDate,
      displayTime,
      originalSelection: `${selectedDate} ${selectedTime}`,
      timezoneOffset: isDSTActive ? +2 : +1, // CET is UTC+1, CEST is UTC+2
      isDST: isDSTActive,
      timezoneAbbrev: isDSTActive ? "CEST" : "CET",
      ...timezoneInfo
    };
  }
};

const formatDate = (inputDate: string | Date): string | null => {
  const date = new Date(inputDate);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  const resultDate = `${year}-${month}-${day}`;

  if (resultDate === "NaN-NaN-NaN") return null;
  return resultDate;
};

const RegionalHeader = ({ timezoneInfo, timezoneAwareData }) => {
  const translate = useTranslate();

  return (
    <View border="base" cornerRadius="base" padding="base">
      <BlockStack spacing="tight">
        <InlineLayout spacing="tight" blockAlignment="center">
          <Text size="large" emphasis="bold">
            {timezoneInfo.flagEmoji} {translate(timezoneInfo.region === "North America" ? "northAmerica" : "europe")}
          </Text>
          <Text appearance="subdued" size="small">
            {translate(timezoneInfo.region === "North America" ? "pacificTime" : "centralEuropeanTime")}
          </Text>
        </InlineLayout>

        {timezoneAwareData && (
          <>
            <Divider />
            <View padding="tight" border="base" cornerRadius="small">
              <BlockStack spacing="extraTight">
                <InlineLayout spacing="tight" blockAlignment="center">
                  <Text>🕐</Text>
                  <Text emphasis="bold">
                    {timezoneAwareData.displayDate} at {timezoneAwareData.displayTime}
                  </Text>
                </InlineLayout>
                <Text appearance="subdued" size="small">
                  {translate("selectedTime", {
                    timezone: timezoneInfo.timezone,
                    abbreviation: timezoneAwareData.timezoneAbbrev || timezoneInfo.timeZoneLabel
                  })}
                  {timezoneAwareData.timezoneOffset && ` UTC${timezoneAwareData.timezoneOffset > 0 ? '+' : ''}${timezoneAwareData.timezoneOffset}`}
                  {timezoneAwareData.isDST !== undefined && (
                    timezoneAwareData.isDST ? ` (${translate("daylightSaving")})` : ` (${translate("standardTime")})`
                  )}
                </Text>
              </BlockStack>
            </View>
          </>
        )}
      </BlockStack>
    </View>
  );
};

const RegionalDateTimeSelector = ({ timezoneInfo, selectedDate, selectedTime, onDateChange, onTimeChange, defaultDisabled }) => {
  const translate = useTranslate();

  const regionIcon = timezoneInfo.region === "North America" ? "🇺🇸" : "🇪🇺";
  const dateFormatHelper = timezoneInfo.region === "North America"
    ? translate("formatDateUS")
    : translate("formatDateEU");

  // Check if selected date would be in DST to show appropriate message
  let dstStatus = "";
  if (selectedDate && selectedTime) {
    const [year, month, day] = selectedDate.split('-').map(Number);
    const testDate = new Date(year, month - 1, day);
    const isInDST = isDST(testDate, timezoneInfo.timezone);

    if (timezoneInfo.region === "North America") {
      dstStatus = isInDST ? translate("pdtDaylightTime") : translate("pstStandardTime");
    } else {
      dstStatus = isInDST ? translate("cestSummerTime") : translate("cetStandardTime");
    }
  }

  return (
    <View
      border="base"
      cornerRadius="base"
      padding="base"
    >
      <BlockStack spacing="base">
        <InlineLayout spacing="tight" blockAlignment="center">
          <Text emphasis="bold">{regionIcon}</Text>
          <Text emphasis="bold">
            {timezoneInfo.region === "North America" ? translate("selectDateTimePacific") : translate("selectDateTimeCET")}
            {dstStatus}
          </Text>
        </InlineLayout>

        <BlockStack spacing="tight">
          <BlockStack spacing="extraTight">
            <DateField
              label={translate("dateLabel", { format: timezoneInfo.dateFormat }) as string}
              value={selectedDate ?? undefined}
              disabled={defaultDisabled}
              onChange={onDateChange}
            />
            <Text appearance="subdued" size="small">
              {dateFormatHelper}
            </Text>
          </BlockStack>

          <BlockStack spacing="extraTight">
            <Select
              label={timezoneInfo.use24Hour ? translate("timeLabel24") : translate("timeLabel12")}
              options={generateTimeOptions(timezoneInfo.use24Hour)}
              value={selectedTime ?? undefined}
              onChange={onTimeChange}
              placeholder={timezoneInfo.use24Hour ? translate("selectTimePlaceholder24") : translate("selectTimePlaceholder12")}
            />
            <Text appearance="subdued" size="small">
              {timezoneInfo.use24Hour ? translate("european24HourFormat") : translate("american12HourFormat")}
            </Text>
          </BlockStack>
        </BlockStack>

        <Text appearance="info" size="small">
          {timezoneInfo.region === "North America"
            ? translate("selectingTimePacific")
            : translate("selectingTimeCET")
          }
        </Text>
      </BlockStack>
    </View>
  );
};

const RegionalInstructions = ({ timezoneInfo }) => {
  const translate = useTranslate();

  const instructionsKey = timezoneInfo.region === "North America"
    ? "northAmericaInstructions"
    : "europeInstructions";

  const limitationKey = timezoneInfo.region === "North America"
    ? "northAmericaLimitation"
    : "europeLimitation";

  return (
    <BlockStack spacing="tight">
      <Text>
        {translate(instructionsKey)}
      </Text>
      <Text appearance="warning" size="small">
        {translate(limitationKey)}
      </Text>
    </BlockStack>
  );
};

function Extension() {
  const translate = useTranslate();
  const { extension, shop } = useApi();
  const buyerIdentity = useCustomer();
  const shippingAddress = useShippingAddress();
  const applyShippingAddressChange = useApplyShippingAddressChange();

  const [getAdmin, setAdmin] = useState(Object.values(admins).find((admin) => admin.email === buyerIdentity?.email) ?? null);
  const [getSelectedDate, setSelectedDate] = useState<string | null>(null);
  const [getSelectedTime, setSelectedTime] = useState<string | null>(null);

  // Get timezone info based on shipping address
  const timezoneInfo = getTimezoneInfo(shippingAddress?.countryCode);
  const timezoneAwareData = createTimezoneAwareDate(getSelectedDate, getSelectedTime, shippingAddress?.countryCode);
  const defaultDisabled: DisabledDate[] = [
    { end: formatDate(new Date((new Date()).setDate((new Date()).getDate() - 1))) },
    { start: formatDate(new Date((new Date()).setDate((new Date()).getDate() + 30))) }
  ];

  useEffect(() => {
    if (getAdmin && getSelectedDate && getSelectedTime) {
      // Create the date object that represents the selected time in the user's timezone
      const selectedDateTime = createTimezoneAwareDate(getSelectedDate, getSelectedTime, shippingAddress?.countryCode);

      applyShippingAddressChange({
        type: "updateShippingAddress",
        address: {
          // Use the UTC date for consistent backend processing
          company: `${buyerIdentity.email}#${generateUniqueString(selectedDateTime?.utcDate || createDateObject(getSelectedDate, getSelectedTime), getAdmin?.email, getAdmin?.challenge_tag)}`
        }
      });
    }
  }, [getSelectedDate, getSelectedTime, applyShippingAddressChange, shippingAddress?.countryCode, buyerIdentity.email, getAdmin]);

  if (!getAdmin) return null;

  return (
    <BlockStack border={"dashed"} padding={"tight"} spacing="base">
      <Banner
        title={`${timezoneInfo.flagEmoji} ${translate("title")} - ${translate(timezoneInfo.region === "North America" ? "northAmerica" : "europe")}`}
        status="info"
        collapsible={true}
      >
        <BlockStack spacing="base">
          <TextBlock emphasis="italic" appearance="info">
            {translate("notice")}
          </TextBlock>

          <RegionalHeader timezoneInfo={timezoneInfo} timezoneAwareData={timezoneAwareData} />

          <RegionalInstructions timezoneInfo={timezoneInfo} />

          <RegionalDateTimeSelector
            timezoneInfo={timezoneInfo}
            selectedDate={getSelectedDate}
            selectedTime={getSelectedTime}
            onDateChange={(date) => setSelectedDate(date)}
            onTimeChange={(time) => setSelectedTime(time)}
            defaultDisabled={defaultDisabled}
          />

          {timezoneAwareData && getSelectedDate && getSelectedTime && (
            <View border="base" cornerRadius="base" padding="base">
              <BlockStack spacing="tight">
                <InlineLayout spacing="tight" blockAlignment="center">
                  <Text>✅</Text>
                  <Text emphasis="bold" size="medium">
                    {translate("simulationActive")}
                  </Text>
                </InlineLayout>

                <Divider />

                <BlockStack spacing="extraTight">
                  <InlineLayout spacing="tight" blockAlignment="center">
                    <Text appearance="subdued" size="small">
                      {translate("selectedLabel", { timezone: timezoneAwareData.timezoneAbbrev || timezoneInfo.timeZoneLabel })}
                    </Text>
                    <Text size="small">{timezoneAwareData.displayDate} {timezoneAwareData.displayTime}</Text>
                  </InlineLayout>

                  <InlineLayout spacing="tight" blockAlignment="center">
                    <Text appearance="subdued" size="small">{translate("utcForBackend")}</Text>
                    <Text emphasis="bold" size="small">
                      {timezoneAwareData.isoString}
                    </Text>
                  </InlineLayout>

                  <Text appearance="success" size="small">
                    {timezoneInfo.region === "North America"
                      ? translate("shippingCalculatedPacific", {
                        time: timezoneAwareData.displayTime,
                        timezone: timezoneAwareData.timezoneAbbrev || 'Pacific Time',
                        dst: timezoneAwareData.isDST ? translate("daylightSuffix") : translate("standardSuffix")
                      })
                      : translate("shippingCalculatedEuropean", {
                        time: timezoneAwareData.displayTime,
                        timezone: timezoneAwareData.timezoneAbbrev || 'MEZ',
                        dst: timezoneAwareData.isDST ? translate("summerSuffix") : translate("normalSuffix")
                      })
                    }
                  </Text>
                </BlockStack>
              </BlockStack>
            </View>
          )}
        </BlockStack>
      </Banner>
    </BlockStack>
  );
}