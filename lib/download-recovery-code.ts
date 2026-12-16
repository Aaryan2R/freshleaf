export function downloadRecoveryCode(code: string) {
  const contents = [
    "FreshLeaf PIN recovery code",
    "",
    "Keep this file private. Use this code with your shop email if you forget your PIN.",
    "The code changes after it is used to reset your PIN.",
    "",
    code,
    ""
  ].join("\n");
  const file = new Blob([contents], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "freshleaf-recovery-code.txt";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
