import { useState } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { gamesData } from "../../data/gamesData";
import { applyProgressBackup, createProgressBackup } from "../../utils/progressBackup";

export default function ProgressBackup() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);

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
    try {
      const result = applyProgressBackup(await file.text(), window.localStorage, gamesData);
      if (!result.ok) {
        setError(true);
        setStatus(result.error);
        return;
      }
      setError(false);
      setStatus("Progress restored. Reloading GameVault…");
      window.setTimeout(() => window.location.reload(), 300);
    } catch {
      setError(true);
      setStatus("The selected backup could not be read.");
    }
  };

  return (
    <SSection aria-labelledby="progress-backup-heading">
      <SHeading id="progress-backup-heading">Progress backup</SHeading>
      <SDescription>Back up favorites, recently played games, best scores, run history, and game preferences on this device.</SDescription>
      <SActions>
        <SButton type="button" onClick={exportProgress}>Export progress</SButton>
        <SLabel>
          Import progress
          <input type="file" accept="application/json,.json" aria-label="Import GameVault progress backup" onChange={importProgress} />
        </SLabel>
      </SActions>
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
const SStatus = styled.p`
  min-height: 1.2em;
  margin-top: ${theme.space[2]}px;
  color: ${theme.colors.textMuted};
  font-size: .75rem;
`;
