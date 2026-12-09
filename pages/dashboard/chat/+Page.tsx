import { AdminGate } from '../../../components/AdminGate'
import { ChatAdmin } from '../../../components/ChatAdmin'

export { Page }

function Page() {
  return (
    <AdminGate section="chat">
      <ChatAdmin embedded />
    </AdminGate>
  )
}
