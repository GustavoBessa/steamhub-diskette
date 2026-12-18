# Configuração Steam

Em **Gerenciar biblioteca**, preencha seu SteamID64 e sua chave API e clique em **Salvar configuração Steam**. O arquivo `steam-config.json` fica na pasta de dados do aplicativo (normalmente `%APPDATA%\meu-hub-steam`). A chave é criptografada com o `safeStorage` do Electron e reutilizada no processo principal. Ela não é enviada de volta à interface.

## Bibliotecas dos membros

Na seção **Família Steam**, informe até cinco membros, um por linha, no formato `Nome | SteamID64`. Use **Salvar membros** ou **Sincronizar membros**. Os nomes e IDs são salvos em `family-members.json`, separados por sua conta. Não é necessário token temporário nem a chave dos outros membros. Cada membro precisa deixar os detalhes dos jogos públicos.

A sincronização consulta sua própria biblioteca primeiro, depois os membros com sua chave salva. Os jogos são unificados por AppID: múltiplas cópias não geram entradas repetidas. Jogos que você possui têm prioridade e não recebem o ícone de família. Nos demais, o ícone mostra os proprietários ao passar o mouse.

O aplicativo consulta a categoria 62 (Family Sharing) na loja Steam. Se ela estiver presente, o ícone é azul; se a resposta válida não tiver essa categoria, o jogo do membro fica oculto. Se a consulta for inconclusiva, o ícone fica cinza com a indicação de compartilhamento não verificado. A consulta à loja indica suporte do título; não confirma que as contas fazem parte de uma família, que uma licença específica pode ser compartilhada ou que há uma cópia livre para jogar.

As verificações são espaçadas, têm cache de sete dias em `family-sharing-cache.json` e podem ser canceladas. A primeira sincronização pode levar vários minutos em bibliotecas grandes. Em caso de limite da Steam, os jogos restantes ficam não verificados. Uma biblioteca privada ou indisponível interrompe a importação sem alterar jogos. Remover um membro do cadastro não apaga jogos já importados.

## Filtro de instalados

Clique no botão com ícone de instalação no cabeçalho da lista, na coleção ou no gerenciador. Verde significa **somente instalados**; clique novamente para mostrar todos. A busca e o filtro funcionam juntos. O filtro usa as instalações locais confirmadas pela Steam, atualizadas ao abrir a janela, voltar a ela e a cada 30 segundos.
