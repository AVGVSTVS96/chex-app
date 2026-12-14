import { getIosIdForVendorAsync } from "expo-application";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useState } from "react";
import { Linking, Platform } from "react-native";
import * as z from "zod/mini";

import { chex, isStandInServer } from "@/chex";
import { closeDrawer } from "@/hooks/use-drawer";
import { Showing } from "@/hooks/use-field";
import { useSending } from "@/hooks/use-sends";
import { setSidebarOpen } from "@/hooks/use-sidebar";
import { useActive } from "@/hooks/use-watch";
import { alertOf, registerInOrder } from "@/live/notifications";

const enabled = Platform.OS === "ios" && !isStandInServer;
const visible = new Set<string>();

export const useVisibleThread = (id: string) => {
  const showing = useContext(Showing);

  useEffect(() => {
    if (showing) {
      visible.add(id);

      return () => {
        visible.delete(id);
      };
    }
  }, [id, showing]);
};

const fromPush = ({ request: { trigger } }: Notifications.Notification) =>
  alertOf(trigger && "type" in trigger && trigger.type === "push" ? trigger.payload : undefined);

if (enabled) {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const alert = fromPush(notification);
      const show = !!alert && !visible.has(alert.id);

      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    },
  });
}

const open = (response: Notifications.NotificationResponse) => {
  Notifications.clearLastNotificationResponse();
  const alert = fromPush(response.notification);

  if (alert && response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    closeDrawer();
    setSidebarOpen(false);
    router.navigate(alert.route);
  }
};

const register = registerInOrder(async (token) => {
  const installation = await getIosIdForVendorAsync();

  if (installation === null) {
    throw new Error("Device unavailable");
  }

  await chex.notifications(installation.toLowerCase(), token);
});

type Status = "Enable" | "On" | "Off" | "Retry" | "Connecting…";

export const NotificationSettings = createContext<{ status: Status; press: () => void }>({
  status: "Enable",
  press: () => {},
});

export const useNotifications = (working: boolean) => {
  const [status, setStatus] = useState<Status>("Enable");
  const [requested, request] = useState(0);
  const active = useActive();
  const sending = useSending();

  if (active && (working || sending) && requested === 0) {
    request(1);
  }

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const listener = Notifications.addNotificationResponseReceivedListener(open);
    const response = Notifications.getLastNotificationResponse();

    if (response) {
      open(response);
    }

    return () => {
      listener.remove();
    };
  }, []);

  useEffect(() => {
    if (!enabled || !active) {
      return;
    }

    let current = true;
    let changed: Notifications.EventSubscription | undefined;

    const failed = () => {
      if (current) {
        setStatus("Retry");
      }
    };

    const sync = async (device: Notifications.DevicePushToken) => {
      if (current && device.type === "ios") {
        await register(z.string().parse(device.data));

        if (current) {
          setStatus("On");
        }
      }
    };

    const connect = async () => {
      let permission = await Notifications.getPermissionsAsync();

      if (permission.ios?.status === Notifications.IosAuthorizationStatus.NOT_DETERMINED) {
        if (!current || requested === 0) {
          return;
        }

        permission = await Notifications.requestPermissionsAsync({
          ios: { allowAlert: true, allowSound: true, allowBadge: false },
        });
      }

      if (!current) {
        return;
      }

      if (
        !permission.granted &&
        permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL
      ) {
        setStatus("Off");
        await register(null);

        return;
      }

      setStatus("Connecting…");
      changed = Notifications.addPushTokenListener((device) => {
        void sync(device).catch(failed);
      });
      await sync(await Notifications.getDevicePushTokenAsync());
    };

    void connect().catch(failed);

    return () => {
      current = false;
      changed?.remove();
    };
  }, [active, requested]);

  const press = () => {
    if (status === "On" || status === "Off") {
      void Linking.openSettings();
    } else {
      request((n) => n + 1);
    }
  };

  return { status, press };
};
