const title = document.querySelector('.hero-title');

// --- 👇 MEJORA AQUÍ 👇 ---
// Solo ejecuta el glitch si SÍ encontró el título en la página
if (title) {

  function glitch() {
    const jumps = 5;       // cantidad de saltos por secuencia
    const maxOffset = 5;  // desplazamiento máximo en px
    const minOffset = 3;   // desplazamiento mínimo en px
    let i = 0;

    function moveNext() {
      if (i < jumps) {
        // generar coordenadas aleatorias dentro del rango
        const x = Math.random() * (maxOffset - minOffset) + minOffset;
        const y = Math.random() * (maxOffset - minOffset) + minOffset;
        const xSign = Math.random() < 0.1 ? -30 : 10;
        const ySign = Math.random() < 0.4 ? -15 : 10;

        title.style.transform = `translate(${x * xSign}px, ${y * ySign}px)`;
        i++;
        setTimeout(moveNext, 50); // 100ms entre saltos
      } else {
        // volver al origen después de la secuencia
        title.style.transform = `translate(0,0)`;
        setTimeout(glitch, 3000);  // espera 3s antes de repetir
      }
    }

    moveNext();
  }

  glitch();

} // --- 👆 FIN DEL 'IF' 👆 ---