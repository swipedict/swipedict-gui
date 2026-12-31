import { computed, ref, watch } from 'vue';

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'theme';
const BAR_COLOR = { light: '#6366f1', dark: '#06061a' }; // as in index.html

/** What the learner chose; without a choice the app looks like the rest of the device. */
const saved = localStorage.getItem(KEY);
const theme = ref<Theme>(saved === 'light' || saved === 'dark' ? saved : 'system');

const deviceDark = window.matchMedia('(prefers-color-scheme: dark)');
const isDeviceDark = ref(deviceDark.matches);
deviceDark.addEventListener('change', ({ matches }) => { isDeviceDark.value = matches; });

const isDark = computed(() => theme.value === 'system' ? isDeviceDark.value : theme.value === 'dark');

watch(theme, chosen => {
    if (chosen === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, chosen);
});
watch(isDark, dark => {
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = BAR_COLOR[dark ? 'dark' : 'light'];
}, { immediate: true });

export function useTheme() {
    function toggleDarkMode() {
        theme.value = isDark.value ? 'light' : 'dark';
    }

    return { theme, isDark, toggleDarkMode };
}
