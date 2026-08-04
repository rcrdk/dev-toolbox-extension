# 🧰 Dev Toolbox

Extensão para navegadores Chromium (Manifest V3) com tarefas do dia a dia de desenvolvimento: limpar storage do site atual, testar overrides de usuário via cookie e copiar textos de PR/branch a partir de issues do GitHub.

## ⚙️ Funcionalidades

### 🗄️ Storage

| Comando | Descrição |
|---------|-----------|
| **Limpar IndexedDB** | Remove IndexedDB da origin da aba ativa e redireciona a página (evita dialog de reenvio de formulário). |
| **Limpar storage (sem cookies de sessão)** | Remove IndexedDB, localStorage, cache, Cache Storage, service workers, file systems e WebSQL. Mantém cookies de sessão. Remove `@DEV:USER_ID_OVERRIDE` na origin da aba (se permitido). Limpa `sessionStorage` via script e recarrega a página. |

### 🍪 Test userId

Define o cookie `@DEV:USER_ID_OVERRIDE` na **origin da aba ativa** para testar server actions do Next.js com outro usuário. Na primeira vez em cada site, o Chrome pede permissão.

| Comando | Descrição |
|---------|-----------|
| **Definir** | Grava `@DEV:USER_ID_OVERRIDE`, limpa IndexedDB e redireciona a página. |
| **Limpar** | Remove `@DEV:USER_ID_OVERRIDE`, limpa IndexedDB e redireciona a página. |

Abra a aba do app antes de usar. A página é redirecionada para a mesma URL após cada ação. O cookie é host-only (não compartilha entre subdomínios).

O campo **Valor** aceita só dígitos (até 4, `0`–`9999`); caracteres inválidos são filtrados ao digitar. Ao tentar gravar um valor vazio ou não numérico, o campo e o rótulo ficam vermelhos.

### 🔴 Badge de overrides ativos

O ícone da extensão mostra um badge vermelho com a contagem de overrides de cookie aplicados na origin da aba ativa. Atualiza automaticamente ao trocar de aba, quando a página termina de carregar e sempre que o cookie de override muda — mesmo sem abrir o popup.

### 🐙 GitHub

Requer uma aba aberta em uma issue: `github.com/{owner}/{repo}/issues/{id}`.

| Comando | Descrição |
|---------|-----------|
| **Copiar PR da issue** | Copia título e descrição formatados para pull request. |
| **Copiar prefixo de branch** | Copia prefixo no formato `stage-{initials}{issueId}`. |

#### Exemplos

Repo `meu-backend`, issue `#42`:

- **PR:** `MB-42 | Título da issue` + link markdown
- **Branch:** `stage-mb42`

Regras de iniciais do repo:

- `meu-repo` → `MR`
- `backend` → `BE`

## 📦 Instalação

1. Clone ou baixe este repositório.
2. Abra `chrome://extensions`.
3. Ative **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e selecione a pasta do projeto.

### Outros navegadores Chromium

O mesmo pacote funciona sem alterações em navegadores baseados em Chromium:

| Navegador | Instalação |
|-----------|------------|
| **Google Chrome** | `chrome://extensions` |
| **Microsoft Edge** | `edge://extensions` |
| **Brave** | `brave://extensions` |
| **Opera** | `opera://extensions` |
| **Arc** | `arc://extensions` |

## ✅ Compatibilidade

### Navegadores

| | Chrome / Edge / Brave / Opera | Firefox | Safari |
|---|:---:|:---:|:---:|
| Suporte | ✅ | ❌ | ❌ |

Requer **Manifest V3** e APIs `chrome.browsingData`, `chrome.scripting`, `chrome.tabs` e `chrome.cookies`. Navegadores Chromium recentes (Chrome **88+**) são suportados.

### Sistemas operacionais

Funciona em **macOS**, **Windows**, **Linux** e **ChromeOS** — onde houver Chrome ou outro navegador Chromium compatível.

### Comandos de storage

| Contexto | Suportado |
|----------|-----------|
| Páginas `http://` e `https://` | ✅ |
| `chrome://`, `about:`, `file://`, Web Store | ❌ |
| Limpeza por origin (domínio da aba ativa) | ✅ |

### Comandos GitHub

| Contexto | Suportado |
|----------|-----------|
| URL `github.com/{owner}/{repo}/issues/{id}` | ✅ |
| GitHub Enterprise (domínio próprio) | ❌ |
| Pull requests, projects, outros paths | ❌ |

O título da issue é lido do DOM da página; mudanças no layout do GitHub podem exigir ajuste nos seletores.

## 🚀 Uso

1. Clique no ícone da extensão na barra do navegador.
2. Escolha o comando no popup.
3. O feedback aparece no rodapé do popup.
4. Após uma ação bem-sucedida, o popup fecha sozinho depois de 1,5s.

Para comandos GitHub, abra a issue antes de usar a extensão.

## 🔐 Permissões

| Permissão | Motivo |
|-----------|--------|
| `browsingData` | Limpar IndexedDB e outros dados por origin |
| `activeTab` | Acessar a aba ativa |
| `scripting` | Ler título da issue e limpar `sessionStorage` |
| `tabs` | Redirecionar/recarregar a aba, detectar navegação para atualizar o badge |
| `cookies` | Definir/remover/observar o cookie `@DEV:USER_ID_OVERRIDE` |
| `https://github.com/*` | Executar script em páginas de issues do GitHub |
| `http://*/*`, `https://*/*` (opcional) | Cookie `@DEV:USER_ID_OVERRIDE` — pedida por site ao usar |

## 📁 Estrutura do projeto

```
dev-toolbox-extension/
├── manifest.json         # Manifest V3
├── background.js         # Service worker (badge de overrides ativos)
├── popup.html            # Estrutura do popup
├── popup.css             # Estilos (Chrome / Material tokens, light/dark)
├── popup.js              # Lógica dos comandos
├── shared-constants.js   # Constantes compartilhadas entre popup e background
├── icon16.png
├── icon48.png
└── icon128.png
```

## 🛠️ Desenvolvimento

Após alterar arquivos, clique em **Recarregar** em `chrome://extensions` na página da extensão. Alterações em `background.js` exigem esse mesmo passo — o service worker não recarrega sozinho.

Popup segue as práticas de UI do Chrome: list items, seções, suporte a `prefers-color-scheme` e scripts externos (CSP).
