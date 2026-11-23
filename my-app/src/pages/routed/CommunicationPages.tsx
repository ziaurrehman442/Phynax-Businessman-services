import { CommunicationPage } from "../CommunicationPage";
import { WhatsappPage as WhatsappWorkspace } from "../WhatsappPage";
import type { PageRegistry, RoutedPageProps } from "./types";

function communicationPage(page: string) {
  return function SharedCommunicationPage({ user, navigate }: RoutedPageProps) {
    return <CommunicationPage user={user} page={page} navigate={navigate} />;
  };
}

export const MessagesPage = communicationPage("Messages");
export const MeetingsPage = communicationPage("Meetings");
export const AiChatPage = communicationPage("AI chat");
export const NotificationsPage = communicationPage("Notifications");
export const WhatsappPage = ({ user }: RoutedPageProps) => <WhatsappWorkspace user={user} />;

export const communicationPages: PageRegistry = {
  Messages: MessagesPage,
  Meetings: MeetingsPage,
  "AI chat": AiChatPage,
  WhatsApp: WhatsappPage,
};
