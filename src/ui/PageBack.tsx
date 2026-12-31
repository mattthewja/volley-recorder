import type { ReactNode } from "react";
import { ViewIcon } from "./VisualIdentity";

export function PageBack({ label, onBack, disabled, navigation }: {
  label: string;
  onBack: () => void;
  disabled?: boolean;
  navigation?: ReactNode;
}) {
  return <header className="page-back">
    <button type="button" className="back-button" disabled={disabled} onClick={onBack} autoFocus>
      <ViewIcon name="back" />{label}
    </button>
    {navigation}
  </header>;
}
