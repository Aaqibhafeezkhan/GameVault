import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { gamesData } from "../../data/gamesData";
import { applyProgressBackup, createProgressBackup, validateProgressBackup } from "../../utils/progressBackup";

export default function ProgressBackup() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);
  const [pendingBackup, setPendingBackup] = useState(null);
  const fileInputRef = useRef(null);
  const confirmButtonRef = useRef(null);
  const wasConfirmingRef = useRef(false);

  useEffect(() => {
    if (pendingBackup) {
      confirmButtonRef.current?.focus();
      wasConfirmingRef.current = true;
    } else if (wasConfirmingRef.current) {
      fileInputRef.current?.focus();
      wasConfirmingRef.current = false;
    }
  }, [pendingBackup]);

  const exportProgress = () => {
    try {
      const contents = createProgressBackup(window.localStorage, gamesData);
      const url = URL.createObjectURL(new Blob([contents], { type: "application/json;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "gamevault-progress-v1.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError(false);
      setStatus("Progress backup downloaded.");
    } catch {
      setError(true);
      setStatus("Progress backup could not be created in this browser.");
    }
  };

  const importProgress = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPendingBackup(null);
    try {
      const contents = await file.text();
      const validation = validateProgressBackup(contents, gamesData);
      if (!validation.ok) {
        setError(true);
        setStatus(validation.error);
        return;
      }
      setError(false);
      setStatus("Review the restore before replacing this browser's saved progress.");
      setPendingBackup(contents);
    } catch {
      setError(true);
      setStatus("The selected backup could not be read.");
    }
  };

  const confirmImport = () => {
    if (!pendingBackup) return;
    try {
      const result = applyProgressBackup(pendingBackup, window.localStorage, gamesData);
      setPendingBackup(null);
      if (!result.ok) {
        setError(true);
        setStatus(result.error);
        return;
      }
      setError(false);
      setStatus("Progress restored. Reloading GameVault…");
      window.setTimeout(() => window.location.reload(), 300);
    } catch {
      setPendingBackup(null);
      setError(true);
      setStatus("Browser storage could not restore this backup.");
    }
  };

  const cancelImport = () => {
    setPendingBackup(null);
    setError(false);
    setStatus("Import cancelled. Your saved progress was not changed.");
  };

  return (
    <SSection aria-labelledby="progress-backup-heading">
      <SHeading id="progress-backup-heading">Progress backup</SHeading>
      <SDescription>Back up favorites, recently played games, best scores, run history, and game preferences on this device.</SDescription>
      <SActions>
        <SButton type="button" onClick={exportProgress}>Export progress</SButton>
        <SLabel>
          Import progress
          <input ref={fileInputRef} type="file" accept="application/json,.json" aria-label="Import GameVault progress backup" onChange={importProgress} />
        </SLabel>
      </SActions>
      {pendingBackup && (
        <SConfirm
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="progress-import-heading"
          aria-describedby="progress-import-description"
        >
          <SConfirmHeading id="progress-import-heading">Replace saved progress?</SConfirmHeading>
          <SConfirmDescription id="progress-import-description">
            This backup replaces favorites, recently played games, best scores, run history, and game preferences in this browser. You can cancel without changing anything.
          </SConfirmDescription>
          <SConfirmActions>
            <SConfirmButton ref={confirmButtonRef} type="button" onClick={confirmImport}>Confirm restore</SConfirmButton>
            <SCancelButton type="button" onClick={cancelImport}>Cancel</SCancelButton>
          </SConfirmActions>
        </SConfirm>
      )}
      <SStatus role={error ? "alert" : "status"} aria-live="polite">{status}</SStatus>
    </SSection>
  );
}

const SSection = styled.section`
  margin: 0 0 ${theme.space[4]}px;
  padding: ${theme.space[3]}px;
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  background: ${theme.colors.surface};
`;
const SHeading = styled.h2`
  color: ${theme.colors.text};
  font-size: .9rem;
  font-weight: 700;
`;
const SDescription = styled.p`
  margin-top: 4px;
  color: ${theme.colors.textMuted};
  font-size: .78rem;
  line-height: 1.5;
`;
const SActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${theme.space[2]}px;
  margin-top: ${theme.space[3]}px;
`;
const SButton = styled.button`
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid ${theme.colors.accent};
  border-radius: ${theme.radius.sm};
  color: #fff;
  background: ${theme.colors.accent};
  font-size: .78rem;
  font-weight: 650;
`;
const SLabel = styled.label`
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  color: ${theme.colors.text};
  background: ${theme.colors.bg};
  font-size: .78rem;
  font-weight: 650;
  cursor: pointer;

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  &:focus-within {
    outline: 3px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;
const SConfirm = styled.div`
  margin-top: ${theme.space[3]}px;
  padding: ${theme.space[3]}px;
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  background: ${theme.colors.bg};
`;
const SConfirmHeading = styled.h3`
  margin: 0;
  color: ${theme.colors.text};
  font-size: .9rem;
  font-weight: 700;
`;
const SConfirmDescription = styled.p`
  margin-top: ${theme.space[2]}px;
  color: ${theme.colors.textMuted};
  font-size: .78rem;
  line-height: 1.5;
`;
const SConfirmActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${theme.space[2]}px;
  margin-top: ${theme.space[3]}px;
`;
const SConfirmButton = styled(SButton)`
  &:focus-visible {
    outline: 3px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;
const SCancelButton = styled.button`
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  color: ${theme.colors.text};
  background: ${theme.colors.surface};
  font-size: .78rem;
  font-weight: 650;

  &:focus-visible {
    outline: 3px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;
const SStatus = styled.p`
  min-height: 1.2em;
  margin-top: ${theme.space[2]}px;
  color: ${theme.colors.textMuted};
  font-size: .75rem;
`;
