import { onActivated, onDeactivated, onMounted, onUnmounted, ref, type Ref } from 'vue';

/** Whether the page is on screen. In <keep-alive> it lives on while another page covers it. */
export function usePageShown(): Readonly<Ref<boolean>> {
    const isShown = ref(false);
    const show = () => { isShown.value = true; };
    const hide = () => { isShown.value = false; };
    onMounted(show);
    onActivated(show);
    onDeactivated(hide);
    onUnmounted(hide);
    return isShown;
}
