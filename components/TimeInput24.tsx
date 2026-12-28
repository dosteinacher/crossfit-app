export default function TimeInput24({
  id,
  value,
  onChange,
  required = false,
  ariaLabel,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  ariaLabel?: string;
  className: string;
}) {
  return (
    <input
      id={id}
      type="text"
      inputMode="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
      placeholder="HH:MM"
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
      title="Enter time in 24-hour format, e.g. 18:30"
      maxLength={5}
      autoComplete="off"
      required={required}
      className={className}
    />
  );
}
