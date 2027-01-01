"use client";

import { useRef, type ComponentProps, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChunkyCloseIcon } from "./icons";
import ui from "./ui.module.css";
import s from "./SearchInput.module.css";

type Props = Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "className" | "ref"> & {
  value: string;
  onChange: (value: string) => void;
  icon?: ReactNode;
};

export default function SearchInput({ value, onChange, icon, ...rest }: Props) {
  const t = useTranslations("addSpot");
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={s.box}>
      {icon && <span className={s.icon}>{icon}</span>}
      <input
        {...rest}
        ref={input}
        className={`${ui.input} ${s.input} ${icon ? s.withIcon : ""}`}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
      {value && (
        <span className={s.clearSlot}>
          <button
            type="button"
            className={ui.removeBtnSmall}
            aria-label={t("clear")}
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
          >
            <ChunkyCloseIcon size={16} />
          </button>
        </span>
      )}
    </div>
  );
}
