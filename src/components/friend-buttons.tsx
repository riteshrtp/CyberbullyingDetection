import {
  acceptRequest,
  dropRequest,
  removeFriend,
  sendRequest,
  setCircle,
  unblockPerson,
} from "@/server/actions/social";
import type { Circle } from "@/server/db";
import type { Relationship } from "@/server/people";
import { ActionButton, ActionSelect } from "./action-button";

const PRIMARY = "btn btn-primary";

export function FriendButtons({ id, kind, circle }: { id: string; kind: Relationship; circle?: Circle }) {
  if (kind === "none") {
    return (
      <ActionButton action={sendRequest.bind(null, id)} className={PRIMARY}>
        Add friend
      </ActionButton>
    );
  }
  if (kind === "sent") return <ActionButton action={dropRequest.bind(null, id)}>Cancel request</ActionButton>;
  if (kind === "blocked") return <ActionButton action={unblockPerson.bind(null, id)}>Unblock</ActionButton>;
  if (kind === "received") {
    return (
      <>
        <ActionButton action={acceptRequest.bind(null, id, "friends")} className={PRIMARY}>
          Accept
        </ActionButton>
        <ActionButton action={acceptRequest.bind(null, id, "family")}>Accept as family</ActionButton>
        <ActionButton action={dropRequest.bind(null, id)}>Decline</ActionButton>
      </>
    );
  }
  if (kind === "friends") {
    return (
      <>
        <ActionSelect
          action={setCircle.bind(null, id)}
          value={circle ?? "friends"}
          options={{ friends: "Friend", family: "Family" }}
          label="Circle"
        />
        <ActionButton action={removeFriend.bind(null, id)} confirm="Remove this person from your friends?">
          Unfriend
        </ActionButton>
      </>
    );
  }
  return null;
}
