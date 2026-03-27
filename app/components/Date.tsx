import { format, isToday, isYesterday, isThisWeek, isValid } from "date-fns";

/**
 * Different display formats for date presentation
 */
export enum DateFormatStyle {
  /** Show relative dates (Today, Yesterday, etc.) when applicable */
  RELATIVE = "relative",
  /** Always use full date format regardless of how recent */
  FULL = "full",
  /** Show date and time */
  DATETIME = "datetime",
}

/**
 * Configuration options for date formatting
 */
interface DateFormatOptions {
  /** The style to use when formatting the date */
  style?: DateFormatStyle;
  /** Custom format string to use (overrides style) */
  customFormat?: string;
  /** Day of week when the week starts (0 = Sunday, 1 = Monday) */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Formats a date according to how recent it is and the provided options
 * @param date - The date to format
 * @param options - Formatting options
 * @returns Formatted date string or empty string for invalid dates
 */
const formatDate = (
  date: Date | string | number,
  options: DateFormatOptions = {}
): string => {
  const {
    style = DateFormatStyle.RELATIVE,
    customFormat,
    weekStartsOn = 1
  } = options;

  // Handle date parsing and validation
  const parsedDate = date instanceof Date ? date : new Date(date);

  if (!isValid(parsedDate)) {
    console.warn("Invalid date provided to DateComponent:", date);
    return "";
  }

  // Use custom format if provided
  if (customFormat) {
    return format(parsedDate, customFormat);
  }

  // Format based on style
  if (style === DateFormatStyle.FULL) {
    return format(parsedDate, "MMM d, yyyy");
  }

  if (style === DateFormatStyle.DATETIME) {
    return format(parsedDate, "MMM d, yyyy 'at' h:mm a");
  }

  // Relative formatting (default)
  if (isToday(parsedDate)) return "Today";
  if (isYesterday(parsedDate)) return "Yesterday";
  if (isThisWeek(parsedDate, { weekStartsOn })) {
    return format(parsedDate, "EEEE"); // Returns "Monday", "Tuesday", etc.
  }

  return format(parsedDate, "MMM d, yyyy");
};

/**
 * Component for displaying formatted dates
 * @param props - Component props
 * @returns React component that displays a formatted date
 */
interface DateComponentProps {
  /** The date to display */
  date: Date | string | number;
  /** Optional CSS class name */
  className?: string;
  /** Formatting options */
  formatOptions?: DateFormatOptions;
}

const DateComponent: React.FC<DateComponentProps> = ({
  date,
  className,
  formatOptions
}) => {
  return (
    <span className={className}>
      {formatDate(date, formatOptions)}
    </span>
  );
};

export default DateComponent;
