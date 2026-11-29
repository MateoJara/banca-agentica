// Hook de inicio de sesión de Claude Code (.claude/settings.json, compartido por el repo).
// Lo que imprime le llega al Claude de cada persona como contexto: si main avanzó, que haga git pull
// antes de cualquier otra cosa. No cambia nada por sí solo; sin red, no dice nada.
import { execSync } from 'node:child_process';

const git = (cmd) => execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).trim();

const lines = [
  'Equipo Banca agéntica: el personaje de la demo es Francisco (antes Laura, D27). Todo texto, prueba, dato o doc nuevo va para él y en masculino; el agente se presenta como Belita.',
];
try {
  git('fetch -q');
  const behind = Number(git('rev-list --count HEAD..@{u}'));
  if (behind > 0) {
    lines.unshift(
      `PRIMER PASO, antes de cualquier otra cosa y sin preguntar: tu copia está ${behind} commit(s) detrás de origin/main. ` +
        'Corre `git pull` (si hay cambios sin subir: `git stash`, `git pull`, `git stash pop`). Después lee el aviso de arriba de docs/ESTADO.md y cuéntaselo a tu humano en dos líneas.',
    );
  }
} catch {
  // Sin red o sin rama remota: solo el recordatorio del personaje
}
console.log(lines.join('\n'));
