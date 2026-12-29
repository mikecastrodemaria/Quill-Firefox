// Quill - step by step help shown under the errors the user can fix alone.

import { t } from './i18n.js';

// Both browsers at once: the command replaces the current value, so allowing only
// this one would cut Quill off in the other.
const ORIGINS = "chrome-extension://*,moz-extension://*";

// The command depends on how Ollama is started on each system.
const ORIGIN_COMMANDS = {
    Win: `setx OLLAMA_ORIGINS "${ORIGINS}"`,
    Mac: `launchctl setenv OLLAMA_ORIGINS "${ORIGINS}"`,
    Linux: "sudo mkdir -p /etc/systemd/system/ollama.service.d"
        + ` && printf '[Service]\\nEnvironment="OLLAMA_ORIGINS=${ORIGINS}"\\n' | sudo tee /etc/systemd/system/ollama.service.d/quill.conf`
        + " && sudo systemctl daemon-reload && sudo systemctl restart ollama"
};

const system = () => {
    const name = navigator.userAgentData?.platform || navigator.platform || "";
    return /^win/i.test(name) ? "Win" : /^mac/i.test(name) ? "Mac" : "Linux";
};

// Lines of help for an error, or null when its message says it all.
const helpFor = (error) => {
    const os = system();
    if (error.kind === "origin") {
        return { open: `helpOpen${os}`, command: ORIGIN_COMMANDS[os], after: [`helpRestart${os}`, "helpRetry"], note: "helpOriginNote" };
    }
    if (error.kind === "signin") {
        return { open: `helpOpen${os}`, command: "ollama signin", after: ["helpSignin", "helpRetry"], note: "helpSigninNote" };
    }
    return null;
};

export const renderHelp = (lang, error) => {
    const help = helpFor(error);
    if (!help) return null;

    const box = document.createElement("div");
    box.className = "help";
    const list = document.createElement("ol");
    const step = (key) => {
        const li = document.createElement("li");
        li.textContent = t(lang, key);
        list.appendChild(li);
        return li;
    };

    const code = document.createElement("code");
    code.textContent = help.command;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btn";
    copy.textContent = t(lang, "copy");
    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(help.command);
            copy.textContent = t(lang, "copied");
            setTimeout(() => { copy.textContent = t(lang, "copy"); }, 1200);
        } catch {
            // Clipboard refused: select the command so that Ctrl+C works.
            getSelection().selectAllChildren(code);
        }
    });
    const command = document.createElement("div");
    command.className = "help-command";
    command.append(code, copy);
    step(help.open).appendChild(command);
    help.after.forEach(step);

    const note = document.createElement("p");
    note.className = "muted small";
    note.textContent = t(lang, help.note);
    box.append(list, note);
    return box;
};
