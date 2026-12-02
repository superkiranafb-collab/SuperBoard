"""Optional browser-test fixtures; output is outside production DB and repository."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from PIL import Image, ImageDraw, ImageFont
p=Path('/home/user/import-tests');p.mkdir(exist_ok=True)
c=canvas.Canvas(str(p/'customers-text.pdf'),pagesize=A4)
for y,row in [(780,['Customer name','Shop name','Phone']),(750,['PDF Customer','PDF Shop','9876500100'])]:
 for x,txt in zip([35,230,410],row): c.drawString(x,y,txt)
c.save()
im=Image.new('RGB',(1654,400),'white');d=ImageDraw.Draw(im);font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',30)
for y,row in [(60,['Customer name','Shop name','Phone']),(150,['Scan Customer','Scan Shop','9876500200'])]:
 for x,txt in zip([40,620,1150],row): d.text((x,y),txt,font=font,fill='black')
im.save(p/'scan.png');c=canvas.Canvas(str(p/'customers-scan.pdf'),pagesize=(827,220));c.drawImage(str(p/'scan.png'),0,10,width=827,height=200);c.save()
