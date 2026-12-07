from django.contrib import admin

from .models import Course, ExerciseSet, Lesson, Module, Note, Notification, Question, Reel, ReelTranslation, Video, VideoTranslation


class LessonInline(admin.TabularInline):
    model = Lesson
    extra = 0


@admin.register(Module)
class ModuleAdmin(admin.ModelAdmin):
    list_display = ["title", "course", "order"]
    inlines = [LessonInline]


class ModuleInline(admin.TabularInline):
    model = Module
    extra = 0
    show_change_link = True


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "tag", "level", "is_published", "order"]
    list_editable = ["is_published", "order"]
    inlines = [ModuleInline]


class ReelTranslationInline(admin.StackedInline):
    model = ReelTranslation
    extra = 0


@admin.register(Reel)
class ReelAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "course", "topic", "is_published", "created"]
    list_filter = ["course", "is_published"]
    search_fields = ["title", "topic"]
    inlines = [ReelTranslationInline]


class VideoTranslationInline(admin.TabularInline):
    model = VideoTranslation
    extra = 0


@admin.register(Video)
class VideoAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "course", "duration", "is_published"]
    inlines = [VideoTranslationInline]


class QuestionInline(admin.StackedInline):
    model = Question
    extra = 0


@admin.register(ExerciseSet)
class ExerciseAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "type", "xp", "is_published"]
    inlines = [QuestionInline]


admin.site.register([Note, Notification])
