# Projeto: Arcane Combat — Jogo de Fantasia com Visão Computacional

Atue como um desenvolvedor sênior especializado em TypeScript, desenvolvimento de jogos 2D para navegadores e visão computacional.

Quero desenvolver um jogo 2D de fantasia medieval que utiliza a webcam do jogador como mecanismo de controle. O projeto será desenvolvido inicialmente como um MVP (Minimum Viable Product), mas deverá possuir uma arquitetura organizada e preparada para futuras expansões.

## 1. Objetivo do projeto

Desenvolver um jogo de fantasia no qual o jogador utiliza gestos das mãos capturados pela webcam para lançar magias contra inimigos.

O diferencial do projeto é a utilização de visão computacional para reconhecer os movimentos e gestos do jogador, transformando-os em comandos dentro do jogo.

O jogo deverá possuir uma temática medieval fantástica, com magias elementais, inimigos com diferentes características e um sistema de efetividade entre elementos.

## 2. Tecnologias obrigatórias

Utilize as seguintes tecnologias:

- **TypeScript:** linguagem principal do projeto.
- **Vite:** ferramenta de desenvolvimento e build.
- **Phaser 3:** engine responsável pela renderização e lógica do jogo 2D.
- **OpenCV.js:** biblioteca de visão computacional para processamento de imagens.
- **MediaPipe Tasks Vision:** reconhecimento e rastreamento das mãos por meio da webcam.

Priorize o processamento inteiramente no navegador, sem necessidade de backend para as funcionalidades principais.

Não utilize Python ou serviços externos de reconhecimento de gestos.

## 3. Funcionamento da webcam e visão computacional

O sistema deverá:

1. Solicitar autorização para acessar a webcam do usuário.
2. Capturar continuamente os frames da câmera.
3. Utilizar MediaPipe para detectar e rastrear as mãos.
4. Identificar os principais pontos de referência da mão (landmarks).
5. Interpretar os gestos realizados pelo jogador.
6. Encaminhar os gestos reconhecidos para o sistema de combate.

A webcam deverá aparecer em um pequeno painel sobreposto à interface do jogo.

Nesse painel, exiba:
- A imagem da webcam.
- Os pontos de referência detectados na mão.
- As conexões entre os pontos, formando o esqueleto da mão.
- O gesto atualmente reconhecido.

Utilize OpenCV.js para processamento de imagens quando aplicável, integrando-o ao fluxo de visão computacional.

Importante: não utilize OpenCV.js apenas como dependência decorativa. Implemente pelo menos uma funcionalidade real de processamento de imagem utilizando a biblioteca e documente sua finalidade.

## 4. Sistema inicial de magias

Implemente inicialmente três magias elementais:

**Fogo**
- Representada por um gesto de mão aberta.
- Dispara um projétil de fogo.
- Causa dano elevado em inimigos de gelo.

**Gelo**
- Representada por um punho fechado.
- Dispara um projétil de gelo.
- Pode congelar inimigos e reduzir sua movimentação.
- Possui efetividade contra inimigos de fogo.

**Raio**
- Representado por dois dedos levantados (indicador e médio).
- Dispara um raio elétrico.
- Atordoa temporariamente os inimigos.

Os gestos deverão ser reconhecidos por meio dos landmarks do MediaPipe.

Implemente uma lógica de reconhecimento com tolerância a pequenas variações de posicionamento, evitando disparos repetidos ou trocas constantes de magia por pequenas oscilações na detecção.

Considere utilizar uma janela de estabilização temporal para confirmar os gestos antes de ativar as magias.

## 5. Sistema de inimigos

Implemente três tipos iniciais de inimigos:

- Inimigo de gelo: vulnerável ao fogo.
- Inimigo de fogo: vulnerável ao gelo.
- Inimigo neutro: sem fraqueza elemental específica.

Cada inimigo deverá possuir:
- Quantidade de vida.
- Elemento associado.
- Resistências e vulnerabilidades.
- Velocidade de movimentação.
- Comportamento simples.
- Animação de dano e morte.

Quando uma magia atingir um inimigo:
- Calcule o dano considerando o elemento utilizado.
- Aplique efeitos especiais quando houver vantagem elemental.
- Exiba feedback visual indicando dano crítico, efetividade ou resistência.

Exemplo: quando uma bola de fogo atingir um inimigo de gelo, deverá causar dano adicional e exibir uma indicação de "SUPER EFETIVO!".

## 6. Interface e experiência do jogador

Desenvolva uma interface 2D de fantasia medieval, com identidade visual consistente.

A interface deverá conter:

- Tela inicial com título do jogo.
- Botão para iniciar a partida.
- Solicitação de permissão para utilizar a webcam.
- Área principal do jogo.
- Painel de visualização da webcam.
- Indicador da magia atualmente selecionada.
- Barra de vida dos inimigos.
- Pontuação.
- Indicador de vida do jogador.
- Tela de derrota ou encerramento da partida.

Utilize uma estética de fantasia medieval, com cores, efeitos e elementos visuais relacionados à magia.

Evite uma aparência de protótipo genérico. Mesmo sendo um MVP, o jogo deverá ter uma identidade visual bem definida.

## 7. Mecânica inicial do jogo

Implemente um sistema simples de sobrevivência:

- Os inimigos aparecem em intervalos de tempo.
- Os inimigos se movimentam em direção ao jogador.
- O jogador utiliza os gestos para lançar magias.
- Os projéteis devem atingir os inimigos por meio de colisões.
- Derrotar inimigos concede pontos.
- Se os inimigos alcançarem o jogador, ele perde vida.
- A partida termina quando a vida do jogador chega a zero.

O sistema deverá ser funcional, mesmo que inicialmente os inimigos utilizem comportamentos simples.

## 8. Arquitetura e organização

Organize o projeto de forma modular, separando responsabilidades.

Sugestão de estrutura:

- `src/game/`: cenas, entidades, inimigos, magias e mecânicas do jogo.
- `src/vision/`: integração com OpenCV.js, MediaPipe e reconhecimento de gestos.
- `src/systems/`: combate, dano, pontuação e gerenciamento de estado.
- `src/ui/`: componentes da interface.
- `src/config/`: configurações e constantes.
- `src/types/`: interfaces e tipos compartilhados.

Evite concentrar toda a lógica em um único arquivo ou componente.

A comunicação entre visão computacional e jogo deverá ocorrer por meio de uma interface bem definida, evitando acoplamento direto entre os dois sistemas.

## 9. Requisitos técnicos

- O jogo deverá funcionar em navegadores modernos.
- A webcam deverá funcionar em localhost e em ambientes HTTPS.
- O processamento da webcam deverá ocorrer localmente no navegador.
- Evite bloquear o loop de renderização do jogo durante o processamento dos frames.
- Considere o uso de `requestAnimationFrame` e controle adequado da frequência de processamento.
- Implemente tratamento para falhas de permissão da câmera.
- Implemente tratamento para situações em que nenhuma mão seja detectada.
- Garanta que o usuário consiga encerrar o acesso à webcam.
- Evite vazamentos de memória e listeners duplicados.
- Mantenha o código tipado e organizado.

## 10. Entregáveis

Ao finalizar a primeira versão, espero ter:

1. Projeto configurado e executável.
2. Tela inicial funcional.
3. Webcam integrada.
4. Reconhecimento dos três gestos.
5. Painel de visualização dos landmarks.
6. Sistema de lançamento de magias.
7. Três tipos de inimigos.
8. Sistema de dano e efetividade elemental.
9. Sistema de pontuação e vida.
10. Tela de encerramento.
11. README com instruções para instalação e execução.

## 11. Orientações de desenvolvimento

Antes de começar a implementação:

1. Analise os requisitos e proponha uma arquitetura.
2. Identifique possíveis dificuldades técnicas na integração entre Phaser, OpenCV.js e MediaPipe.
3. Defina como será feita a comunicação entre reconhecimento de gestos e mecânicas do jogo.
4. Apresente um plano de implementação por etapas.

Depois, implemente o projeto.

Não substitua funcionalidades solicitadas por simulações ou dados fictícios. Se algum recurso não puder ser implementado como especificado, explique a limitação e proponha uma alternativa.

Priorize primeiro a funcionalidade completa do MVP e depois o refinamento visual.

O projeto deverá ser preparado para receber novas magias, inimigos, elementos e mecânicas futuramente, sem exigir uma reestruturação completa da arquitetura.
