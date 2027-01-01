# O comando que o Stack Builder copia mostra cada escolha da sua stack

Meta description (145 caracteres): Por que o comando copiado do Stack Builder do Kubo passou a trazer as flags da stack escolhida, e como isso ajuda a revisar e repetir um projeto.

Slug: comando-do-builder-com-todas-as-flags
Data de publicação: 2026-12-14

## Um comando curto esconde decisões

Quando um comando de criar projeto termina com `--yes`, ele diz uma coisa: use o padrão. Funciona, mas quem lê o histórico do terminal seis meses depois não sabe quais foram as escolhas.

O Stack Builder do Kubo mudou isso em 07/12. Segundo a descrição da mudança, o comando copiado deixou de esconder a stack padrão atrás do `--yes`, e passou a mostrar as flags da stack que você escolheu.

## O que você ganha com as flags à vista

- **Revisão.** Antes de rodar, dá para ler `--frontend`, banco, ORM e o resto no próprio comando.
- **Repetição.** O comando serve de registro: o mesmo texto cria o mesmo projeto.
- **Conversa com o time.** Colar o comando numa conversa já explica a stack, sem print.

Se quiser conferir antes de gravar qualquer arquivo, a CLI tem a opção `--dry-run`, que valida a configuração, a compatibilidade e o tratamento do diretório sem escrever nada.

```bash
kubojs my-app --yes --dry-run
```

## As opções de arquitetura entram no comando

Quando você escolhe uma arquitetura no Stack Builder, o comando copiado, a prévia e o link de compartilhamento passam a usar essa escolha, como descreve a documentação de arquitetura. A flag correspondente é `--architecture`, com os valores `feature`, `layered` ou `clean`.

## Um aviso honesto sobre o preset MERN

A mesma mudança acrescentou um aviso no card do preset MERN. O texto diz que esse atalho ainda não passa no smoke test: com `--yes`, a CLI para no setup do MongoDB Atlas, e o typecheck encontra dois pacotes `mongodb`. O aviso também diz que dá para montar as mesmas peças sem usar o card.

Colocar a limitação dentro da interface poupa a pessoa de descobrir isso depois da instalação. Vale conferir o card atual no Stack Builder, porque o aviso pode mudar quando o problema for resolvido.

## O que levar daqui

Um comando que mostra suas escolhas é um comando que você consegue revisar. O Kubo é gratuito e open source, e o Stack Builder é o lugar para montar a sua.
