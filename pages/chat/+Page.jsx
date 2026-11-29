import { ChatAdmin } from '../../components/ChatAdmin'

export { Page }

/** Private owner inbox. All authorization is enforced by the chat backend. */
function Page() {
  return <ChatAdmin />
}
