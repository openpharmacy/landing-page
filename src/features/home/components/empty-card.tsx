import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export function EmptyCard({
  iconSrc,
  title,
  text,
  stacked = false,
  className,
}: {
  iconSrc: string;
  title: string;
  text: string;
  stacked?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex gap-2 rounded-card border border-neutral-300 bg-white p-[15px]",
        stacked ? "flex-col items-start" : "items-center",
        className,
      )}
    >
      <Icon src={iconSrc} size={24} />
      <div className="flex flex-col">
        <span className="text-body-16-bold text-neutral-900 lg:text-subtitle-18-bold">
          {title}
        </span>
        <span
          className={cn(
            "text-caption-12-bold text-secondary-300",
            !stacked && "w-[213px]",
          )}
        >
          {text}
        </span>
      </div>
    </div>
  );
}
