from django.contrib import admin

from .models import Activity, ActivityNote, ActivityTranslation, ActivityVideo, Course, CourseSection, Module, Notification, Question, Reel, ReelTranslation, SectionActivity


class SectionActivityInline(admin.TabularInline):
    model = SectionActivity
    fk_name = "module"
    extra = 0
    autocomplete_fields = ["activity"]


@admin.register(Module)
class ModuleAdmin(admin.ModelAdmin):
    search_fields = ["title"]
    list_display = ["title", "used_in", "updated"]
    inlines = [SectionActivityInline]

    @admin.display(description="Courses")
    def used_in(self, m):
        return ", ".join(c.title for c in m.courses.all()) or "none"


class SectionInline(admin.TabularInline):
    model = CourseSection
    extra = 0
    autocomplete_fields = ["module"]


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "tag", "level", "is_published", "order"]
    list_editable = ["is_published", "order"]
    inlines = [SectionInline]


class ReelTranslationInline(admin.StackedInline):
    model = ReelTranslation
    extra = 0


@admin.register(Reel)
class ReelAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "course", "topic", "is_published", "created"]
    list_filter = ["course", "is_published"]
    search_fields = ["title", "topic"]
    inlines = [ReelTranslationInline]


class VideoInline(admin.StackedInline):
    model = ActivityVideo
    extra = 0


class NoteInline(admin.StackedInline):
    model = ActivityNote
    extra = 0


class QuestionInline(admin.StackedInline):
    model = Question
    extra = 0


class TranslationInline(admin.TabularInline):
    model = ActivityTranslation
    extra = 0


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "type", "course", "xp", "is_published"]
    list_filter = ["type", "is_published"]
    search_fields = ["title", "slug"]
    inlines = [VideoInline, NoteInline, QuestionInline, TranslationInline]


admin.site.register([Notification])
