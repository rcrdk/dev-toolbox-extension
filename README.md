# 🧰 Dev Toolbox

Extensão para navegadores Chromium (Manifest V3) com tarefas do dia a dia de desenvolvimento: limpar dados do site atual, testar overrides de usuário via cookie e copiar textos de pull request e nomes de branch a partir de issues do GitHub.

## ⚙️ Funcionalidades

### 🗄️ Storage

| Comando | Descrição |
|---------|-----------|
| **Limpar IndexedDB** | Remove IndexedDB da origin da aba ativa e redireciona a página (evita dialog de reenvio de formulário). |
| **Limpar dados do site (sem cookies de sessão)** | Remove IndexedDB, localStorage, cache, Cache Storage, service workers e file systems. Mantém cookies de sessão. Remove `@DEV:USER_ID_OVERRIDE` na origin da aba (se permitido). Limpa `sessionStorage` via script e recarrega a página. |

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

Requer uma aba com a issue aberta, em um dos dois formatos:

- **Página da issue:** `github.com/{owner}/{repo}/issues/{id}`
- **Painel lateral do project:** `github.com/orgs/{org}/projects/{n}?pane=issue&issue={owner}|{repo}|{id}`

No painel, `owner`, `repo` e `id` saem do próprio parâmetro `issue` da URL — os botões de branch nem leem a página. O título do PR é lido do DOM do painel.

| Comando | Descrição |
|---------|-----------|
| **Copiar PR da issue** | Copia o título da issue + link markdown para o pull request. |
| **Copiar nome da branch** | Copia `{initials}/issue-{issueId}/replace_name`. |
| **Copiar `git switch -c` da branch** | Copia o mesmo nome já dentro de `git switch -c ...`. |

As iniciais vêm das **duas primeiras palavras do nome do repo**, em minúsculas. `replace_name` é um placeholder fixo — troque à mão depois de colar.

#### Exemplos

Repo `hero-desktop`, issue `Hero Desktop` `#13`:

- **PR:** `Hero Desktop` + `[ISSUE-13](https://github.com/owner/hero-desktop/issues/13)`
- **Branch:** `hd/issue-13/replace_name`
- **Comando:** `git switch -c hd/issue-13/replace_name`

Repo `hero-mobile`, issue `#16`:

- **Branch:** `hm/issue-16/replace_name`

Regras de iniciais do repo:

- `meu-repo` → `mr`
- `backend` → `ba`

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
| Painel de issue em project (`?pane=issue&issue=owner\|repo\|id`) | ✅ |
| GitHub Enterprise (domínio próprio) | ❌ |
| Pull requests, board sem painel aberto, outros paths | ❌ |

O título da issue é lido do DOM da página; mudanças no layout do GitHub podem exigir ajuste nos seletores.

## 🚀 Uso

1. Clique no ícone da extensão na barra do navegador.
2. Escolha o comando no popup.
3. O feedback aparece no rodapé do popup.
4. Após uma ação bem-sucedida, o popup fecha sozinho depois de 0,6s.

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
