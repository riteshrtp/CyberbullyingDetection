import { Notice } from "./ui";

export function SupportNote() {
  return (
    <Notice tone="good">
      It sounds like things are heavy right now. You do not have to carry it alone:{" "}
      <a className="link" href="https://findahelpline.com" target="_blank" rel="noreferrer">
        find someone to talk to, free, in your country
      </a>
      . If you are in immediate danger, call your local emergency number.
    </Notice>
  );
}
