# Meu Hub Steam

Projeto inicial baseado na especificação fornecida. Aplicativo Electron para Windows, com janela frameless e protocolo `meuhub://`.

## Requisitos

- Windows 10/11
- Node.js LTS e npm
- Steam instalada para abrir os jogos

## Executar em modo de desenvolvimento

Abra o terminal nesta pasta e rode:

```bash
npm install
npm start
```

## Registrar o protocolo no Windows

1. Execute `npm install`.
2. Dê duplo clique em `registrar_hub.bat`. O script chama `registrar_hub.ps1` e registra o caminho sem a barra invertida final, evitando problemas com aspas.
3. Autorize a alteração do registro quando solicitado. O registro é feito em `HKEY_CURRENT_USER`, sem privilégios de administrador.
4. Com o app instalado/rodando ou após iniciar, teste estes links no Windows:

```text
meuhub://
meuhub://colecao/multiplayer
meuhub://colecao/rpg
meuhub://jogo/730
```

O `.bat` de registro aponta para o Electron da pasta do projeto; mantenha a pasta no mesmo local depois de registrar. Para remover o protocolo, execute `remover_hub.bat`.

## Personalizar jogos e coleções

Edite `src/data.js`.

- `games`: cadastro dos jogos. `appId` é o AppID numérico da Steam.
- `collections`: cadastro das coleções. `slug` é o identificador usado no deeplink e `gameIds` lista os AppIDs pertencentes à coleção.

Exemplo:

```js
{
  slug: "terror",
  name: "Terror",
  description: "Jogos de suspense e terror.",
  gameIds: ["1091500", "730"]
}
```

Os jogos são exibidos a partir do catálogo configurado, sem consultar a instalação local. Portanto, jogos não instalados também aparecem.

## Gerar instalador Windows

Em um Windows com Node.js:

```bash
npm install
npm run dist
```

O instalador será criado em `dist/`.

## Observações da primeira versão

- O catálogo de exemplo é fictício para demonstração da organização; substitua pelos seus jogos.
- As imagens usam URLs públicas do CDN da Steam e precisam de internet.
- O redirecionamento depende de a Steam estar instalada e de o Windows reconhecer `steam://`.
- A documentação original não especifica sincronização automática com a biblioteca Steam, login Steam, banco de dados ou importação de coleções. Esta versão usa `src/data.js` como fonte de dados local.
- A primeira versão não implementa arrastar a janela; a barra superior pode ser usada como área de arraste.
