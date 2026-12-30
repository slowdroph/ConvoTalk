import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import { useRooms } from "../../hooks/useRooms";
import { useNotifications } from "../../hooks/useNotifications";

export default function NotificationBridge() {
    const { socket } = useSocket();
    const { user } = useAuth();
    const { activeRoom, isRoomMuted } = useRooms();

    useNotifications(socket, user, activeRoom, isRoomMuted);

    return null;
}
