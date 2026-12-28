/** Commands for the tasks that ship in the image. */
export const TASK_TEMPLATES = [
  {
    label: 'Linksys router: restart',
    command:
      'node /data/dist/tasks/linksys_jnap_router_restart.js "192.168.1.1"',
  },
  {
    label: 'Linksys router: LEDs on',
    command:
      'node /data/dist/tasks/linksys_jnap_router_led_on.js "192.168.1.1"',
  },
  {
    label: 'Linksys router: LEDs off',
    command:
      'node /data/dist/tasks/linksys_jnap_router_led_off.js "192.168.1.1"',
  },
  {
    label: 'ZTE router: restart',
    command:
      'node /data/dist/tasks/zte_router_restart.js "192.168.1.1" "admin"',
  },
  {
    label: 'Back up a server over SSH',
    command:
      'node /data/dist/tasks/ssh_backup.js "<ssh_host>" "/backups" "/etc"',
  },
];
