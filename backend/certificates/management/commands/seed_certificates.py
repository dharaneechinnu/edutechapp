from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand

from certificates.models import CertificateDesign, CourseCertificate
from certificates.sample import LAYOUT, background
from content.models import Course


class Command(BaseCommand):
    help = "Add the starter certificate design and sample rules (C++ auto, Full Stack manual with a project)."

    def handle(self, *args, **opts):
        design = CertificateDesign.objects.filter(name="Curiomate classic").first()
        if not design:
            design = CertificateDesign(name="Curiomate classic", layout=LAYOUT, width=3508, height=2480)
            design.background.save("curiomate-classic.png", ContentFile(background()), save=False)
            design.save()
        rules = [
            ("cpp", "auto", False, ""),
            ("fs", "manual", True, "Build a small MERN app (for example a to-do list with login), put the code on GitHub, and submit the repo link. Add a live link in the note if you deployed it."),
        ]
        for slug, mode, project, brief in rules:
            course = Course.objects.filter(slug=slug).first()
            if course:
                CourseCertificate.objects.get_or_create(course=course, defaults=dict(design=design, mode=mode, requires_project=project, project_brief=brief))
        self.stdout.write(self.style.SUCCESS("Certificates: design 'Curiomate classic', C++ auto, Full Stack manual + project."))
