import { Stamp } from "../explore/ExploreArt";
import s from "./PassportArt.module.css";

export default function PassportArt({ next }: { next: string }) {
  return (
    <div className={s.book} aria-hidden="true">
      <div className={s.pageLeft}>
        <span className={s.slot}>
          <Stamp type="park_playground" method="location" label="PARK" size="var(--stamp)" />
        </span>
        <span className={s.slot}>
          <Stamp type="museum" method="location" label="MUSEUM" size="var(--stamp)" />
        </span>
      </div>
      <div className={s.pageRight}>
        <span className={s.slot}>
          <Stamp type="zoo" method="location" label="ZOO" size="var(--stamp)" />
        </span>
        <span className={s.slot}>
          <span className={s.next}>{next}</span>
        </span>
      </div>
    </div>
  );
}
